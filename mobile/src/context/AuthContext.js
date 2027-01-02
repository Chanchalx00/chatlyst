import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { setApiToken, setUnauthorizedHandler } from '../lib/api';
import { clearAllCache } from '../lib/cache';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { getSecureItem, removeSecureItem, setSecureItem } from '../lib/storage';

const AuthContext = createContext(null);
const TOKEN_KEY = 'chatlyst_token';
const USER_KEY = 'chatlyst_user';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [presenceMap, setPresenceMap] = useState({});
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const mergePresence = useCallback((updatedUser) => {
    if (!updatedUser?.id) return;
    setPresenceMap((prev) => ({ ...prev, [updatedUser.id]: updatedUser }));
    setUser((prev) => {
      if (prev && prev.id === updatedUser.id) {
        const merged = { ...prev, ...updatedUser };
        setSecureItem(USER_KEY, JSON.stringify(merged)).catch(() => {});
        return merged;
      }
      return prev;
    });
  }, []);

  const clearSession = useCallback(async () => {
    disconnectSocket();
    clearAllCache();
    setApiToken(null);
    setToken(null);
    setUser(null);
    setPresenceMap({});
    setSocketConnected(false);
    await Promise.all([removeSecureItem(TOKEN_KEY), removeSecureItem(USER_KEY)]).catch(() => {});
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
  }, [clearSession]);

  // Restore saved session on app launch
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [savedToken, savedUser] = await Promise.all([
          getSecureItem(TOKEN_KEY),
          getSecureItem(USER_KEY),
        ]);
        if (cancelled) return;
        if (savedToken) {
          setApiToken(savedToken);
          setToken(savedToken);
          if (savedUser) {
            try {
              const parsed = JSON.parse(savedUser);
              setUser(parsed);
              setPresenceMap({ [parsed.id]: parsed });
            } catch {
              // ignore bad cached user
            }
          }
          const { data } = await api.get('/api/auth/me');
          if (!cancelled) {
            setUser(data);
            setPresenceMap((prev) => ({ ...prev, [data.id]: data }));
            await setSecureItem(USER_KEY, JSON.stringify(data));
          }
        }
      } catch {
        if (!cancelled) await clearSession();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  // Manage STOMP WebSocket connection when authenticated
  useEffect(() => {
    if (!token) {
      disconnectSocket();
      setSocketConnected(false);
      return;
    }

    connectSocket({
      token,
      onPresence: mergePresence,
      onConnect: () => setSocketConnected(true),
      onDisconnect: () => setSocketConnected(false),
    });

    return () => {
      disconnectSocket();
    };
  }, [token, mergePresence]);

  const saveSession = async ({ token: nextToken, user: nextUser }) => {
    setApiToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setPresenceMap((prev) => ({ ...prev, [nextUser.id]: nextUser }));
    await Promise.all([
      setSecureItem(TOKEN_KEY, nextToken),
      setSecureItem(USER_KEY, JSON.stringify(nextUser)),
    ]);
  };

  const login = async (email, password) => {
    const { data } = await api.post('/api/auth/login', { email, password });
    await saveSession(data);
    return data.user;
  };

  const register = async (name, email, password) => {
    const { data } = await api.post('/api/auth/register', { name, email, password });
    await saveSession(data);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // always clear local session
    }
    await clearSession();
  };

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      socketConnected,
      presenceMap,
      mergePresence,
      nowMs,
      login,
      register,
      logout,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, token, loading, socketConnected, presenceMap, mergePresence, nowMs]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
