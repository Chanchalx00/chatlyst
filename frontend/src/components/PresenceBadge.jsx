import { formatDuration, formatLastActive, getLiveSessionSeconds } from '../lib/time';

export default function PresenceBadge({ user, nowMs, showTotal = false }) {
  const isOnline = Boolean(user?.online);
  const liveSec = getLiveSessionSeconds(user, nowMs);
  const totalSec = (user?.totalOnlineSeconds || 0) + liveSec;

  return (
    <span className={`presence-pill ${isOnline ? 'online' : 'offline'}`}>
      <span className={`presence-dot ${isOnline ? 'online pulse-ring' : 'offline'}`} />
      {isOnline ? (
        <span>
          Online · {formatDuration(liveSec)}
          {showTotal ? ` · total ${formatDuration(totalSec)}` : ''}
        </span>
      ) : (
        <span>
          Last active {formatLastActive(user?.lastActiveAt, nowMs)}
          {showTotal && totalSec > 0 ? ` · total ${formatDuration(totalSec)}` : ''}
        </span>
      )}
    </span>
  );
}
