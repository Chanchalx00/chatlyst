export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://chatlyst-production.up.railway.app'
).replace(/\/$/, '');

export const WS_URL =
  process.env.EXPO_PUBLIC_WS_URL ||
  `${API_URL.replace(/^http/, 'ws')}/ws/websocket`;

export function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}
