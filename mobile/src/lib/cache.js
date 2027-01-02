import api from './api';

const store = new Map();
const inFlight = new Map();

export function getCached(key) {
  const entry = store.get(key);
  if (!entry) return null;
  return {
    data: entry.data,
    isFresh: Date.now() < entry.expiresAt,
  };
}

export function setCached(key, data, ttlMs = 25000) {
  store.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function invalidateCache(prefix = '') {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export async function cachedGet(url, { ttlMs = 25000, force = false } = {}) {
  if (!force) {
    const entry = store.get(url);
    if (entry && Date.now() < entry.expiresAt) return entry.data;
  }
  if (inFlight.has(url)) return inFlight.get(url);

  const req = api
    .get(url)
    .then(({ data }) => {
      setCached(url, data, ttlMs);
      return data;
    })
    .finally(() => inFlight.delete(url));

  inFlight.set(url, req);
  return req;
}

export function clearAllCache() {
  store.clear();
  inFlight.clear();
}
