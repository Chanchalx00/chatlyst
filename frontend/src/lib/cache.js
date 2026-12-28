import api from '../api/client';

const cacheStore = new Map();
const inFlight = new Map();

/**
 * Lightweight in-memory GET cache with TTL + in-flight request deduplication.
 * Eliminates duplicate calls (e.g. React StrictMode double-effects) and gives
 * instant cached renders when switching between Dashboard, Chat, and Admin.
 */
export function getCached(key) {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  return {
    data: entry.data,
    isFresh: Date.now() < entry.expiresAt,
  };
}

export function setCached(key, data, ttlMs = 30000) {
  cacheStore.set(key, {
    data,
    expiresAt: Date.now() + ttlMs,
  });
}

export function invalidateCache(prefix = '') {
  if (!prefix) {
    cacheStore.clear();
    return;
  }
  for (const key of cacheStore.keys()) {
    if (key.startsWith(prefix)) cacheStore.delete(key);
  }
}

export async function cachedGet(url, { ttlMs = 30000, force = false } = {}) {
  if (!force) {
    const entry = cacheStore.get(url);
    if (entry && Date.now() < entry.expiresAt) {
      return entry.data;
    }
  }

  if (inFlight.has(url)) {
    return inFlight.get(url);
  }

  const req = api
    .get(url)
    .then(({ data }) => {
      setCached(url, data, ttlMs);
      return data;
    })
    .finally(() => {
      inFlight.delete(url);
    });

  inFlight.set(url, req);
  return req;
}

export function clearAllCache() {
  cacheStore.clear();
  inFlight.clear();
}
