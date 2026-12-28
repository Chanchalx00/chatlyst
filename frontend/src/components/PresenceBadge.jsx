import { formatLastActive } from '../lib/time';

export default function PresenceBadge({ user, nowMs }) {
  const isOnline = Boolean(user?.online);

  return (
    <span className={`presence-pill ${isOnline ? 'online' : 'offline'}`}>
      <span className={`presence-dot ${isOnline ? 'online pulse-ring' : 'offline'}`} />
      {isOnline ? (
        <span>Online</span>
      ) : (
        <span>Last active {formatLastActive(user?.lastActiveAt, nowMs)}</span>
      )}
    </span>
  );
}
