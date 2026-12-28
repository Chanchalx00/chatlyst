import { memo } from 'react';
import { formatLastActive } from '../lib/time';

function PresenceBadge({ user, nowMs, isYou = false }) {
  const isOnline = Boolean(user?.online);

  return (
    <span className={`presence-pill ${isOnline ? 'online' : 'offline'}`}>
      <span className={`presence-dot ${isOnline ? 'online pulse-ring' : 'offline'}`} />
      {isOnline ? (
        <span>Online</span>
      ) : (
        <span>
          {isYou ? 'Online' : `Last active ${formatLastActive(user?.lastActiveAt, nowMs)}`}
        </span>
      )}
    </span>
  );
}

export default memo(PresenceBadge);
