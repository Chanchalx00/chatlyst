import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/client';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { clearAllCache } from '../lib/cache';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('chatlyst_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('chatlyst_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('chatlyst_token')));
  const [socketConnected, setSocketConnected] = useState(false);
  const [presenceMap, setPresenceMap] = useState({});
  const [nowMs, setNowMs] = useState(Date.now());

  // Refresh relative "Last active" timestamps every 30s (keeps mobile fast)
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
        localStorage.setItem('chatlyst_user', JSON.stringify(merged));
        return merged;
      }
      return prev;
    });
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      disconnectSocket();
      setSocketConnected(false);
      return;
    }

    let cancelled = false;
    api
      .get('/api/auth/me')
      .then(({ data }) => {
        if (cancelled) return;
        setUser(data);
        localStorage.setItem('chatlyst_user', JSON.stringify(data));
        setPresenceMap((prev) => ({ ...prev, [data.id]: data }));
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem('chatlyst_token');
        localStorage.removeItem('chatlyst_user');
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    connectSocket({
      token,
      onPresence: mergePresence,
      onConnect: () => setSocketConnected(true),
      onDisconnect: () => setSocketConnected(false),
    });

    return () => {
      cancelled = true;
      disconnectSocket();
    };
  }, [token, mergePresence]);

  const saveSession = ({ token: nextToken, user: nextUser }) => {
    localStorage.setItem('chatlyst_token', nextToken);
    localStorage.setItem('chatlyst_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
    setPresenceMap((prev) => ({ ...prev, [nextUser.id]: nextUser }));
  };

  const login = async (email, password) => {
    const { data } = await api.post('/api/auth/login', { email, password });
    saveSession(data);
    return data.user;
  };

  const register = async (name, email, password) => {
    const { data } = await api.post('/api/auth/register', { name, email, password });
    saveSession(data);
    return data.user;
  };

  const loginWithGoogle = async (credential) => {
    const { data } = await api.post('/api/auth/google', { credential });
    saveSession(data);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // proceed with local sign-out even if server call fails
    }
    disconnectSocket();
    clearAllCache();
    localStorage.removeItem('chatlyst_token');
    localStorage.removeItem('chatlyst_user');
    setToken(null);
    setUser(null);
    setPresenceMap({});
    setSocketConnected(false);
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
      loginWithGoogle,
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
