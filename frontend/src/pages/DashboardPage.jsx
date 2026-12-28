import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  FileImage,
  MessageSquare,
  MessagesSquare,
  RefreshCw,
  Users,
} from 'lucide-react';
import { cachedGet, getCached } from '../lib/cache';
import { useAuth } from '../context/AuthContext';
import PresenceBadge from '../components/PresenceBadge';
import Scene3D from '../components/Scene3DLazy';
import Tilt3D from '../components/Tilt3D';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { getInitials } from '../lib/time';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 280, damping: 24 },
  },
};

const PresenceRow = memo(function PresenceRow({ member, isYou, nowMs }) {
  return (
    <div className={`presence-row ${isYou ? 'is-you' : ''}`}>
      <div className="avatar sm">
        {member.avatarUrl ? (
          <img src={member.avatarUrl} alt={member.name} className="avatar-img" referrerPolicy="no-referrer" />
        ) : (
          getInitials(member.name)
        )}
        <span className={`avatar-dot ${member.online || isYou ? 'online pulse-ring' : 'offline'}`} />
      </div>
      <div className="presence-row-meta">
        <div className="presence-row-title">
          <strong className="truncate">
            {member.name}
            {isYou && <span className="you-tag"> (You)</span>}
          </strong>
          <span className={`role-chip ${member.role.toLowerCase()}`}>{member.role}</span>
        </div>
        <PresenceBadge user={member} nowMs={nowMs} isYou={isYou} />
      </div>
    </div>
  );
});

const GroupSummaryItem = memo(function GroupSummaryItem({ group }) {
  return (
    <Tilt3D maxTilt={6} scale={1.015}>
      <Link to={`/chat?group=${group.id}`} className="group-summary-item">
        <div className="group-summary-main">
          <strong className="truncate">{group.name}</strong>
          <p className="muted small truncate">{group.description || 'No description'}</p>
        </div>
        <div className="group-summary-counts">
          <span>{group.memberCount} members</span>
          <span>{group.messageCount} msgs</span>
        </div>
      </Link>
    </Tilt3D>
  );
});

function SkeletonRows({ count = 3 }) {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-row">
          <div className="skeleton-circle" />
          <div className="skeleton-lines">
            <div className="skeleton-bar w-60" />
            <div className="skeleton-bar w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard', 'Chatlyst overview — live online team members, groups, messages, and shared media.');
  const { user, presenceMap, mergePresence, nowMs } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  // Hydrate immediately from cache for 0ms perceived navigation speed
  const [stats, setStats] = useState(() => (isAdmin ? getCached('/api/dashboard/stats')?.data ?? null : null));
  const [users, setUsers] = useState(() => getCached('/api/users')?.data ?? []);
  const [groups, setGroups] = useState(() => getCached('/api/groups')?.data ?? []);
  const [usersLoading, setUsersLoading] = useState(() => !getCached('/api/users'));
  const [groupsLoading, setGroupsLoading] = useState(() => !getCached('/api/groups'));
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const usersPromise = cachedGet('/api/users', { ttlMs: 25000, force });
      const groupsPromise = cachedGet('/api/groups', { ttlMs: 25000, force });
      const statsPromise = isAdmin
        ? cachedGet('/api/dashboard/stats', { ttlMs: 20000, force })
        : Promise.resolve(null);

      const [usersData, groupsData, statsData] = await Promise.all([
        usersPromise,
        groupsPromise,
        statsPromise,
      ]);

      setUsers(usersData);
      setGroups(groupsData);
      if (statsData) setStats(statsData);
      usersData.forEach((u) => mergePresence(u));
    } finally {
      setUsersLoading(false);
      setGroupsLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin, mergePresence]);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const liveUsers = useMemo(() => {
    return users
      .map((u) => ({ ...u, ...(presenceMap[u.id] || {}) }))
      .sort((a, b) => {
        if (a.id === user?.id) return -1;
        if (b.id === user?.id) return 1;
        return Number(b.online) - Number(a.online) || a.name.localeCompare(b.name);
      });
  }, [users, presenceMap, user?.id]);

  const liveOnlineCount = useMemo(
    () => liveUsers.filter((u) => u.online || u.id === user?.id).length,
    [liveUsers, user?.id]
  );

  const statItems = useMemo(
    () => [
      { label: 'Total Users', value: stats ? stats.totalUsers : '—', icon: Users, tone: 'blue' },
      { label: 'Online Now', value: liveUsers.length ? liveOnlineCount : (stats?.onlineUsers ?? '—'), icon: Activity, tone: 'green', live: true },
      { label: 'Active Groups', value: stats ? stats.totalGroups : '—', icon: MessagesSquare, tone: 'purple' },
      { label: 'Media Shared', value: stats ? stats.mediaFilesShared : '—', icon: FileImage, tone: 'amber' },
    ],
    [stats, liveUsers.length, liveOnlineCount]
  );

  return (
    <div className="page">
      <motion.section
        className="hero-banner glass-panel shimmer-border"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="hero-banner-copy">
          <span className="hero-badge">
            <span className="presence-dot online pulse-ring" />
            <span>
              {usersLoading
                ? 'Syncing live status...'
                : `${liveOnlineCount} teammate${liveOnlineCount === 1 ? '' : 's'} active right now`}
            </span>
          </span>
          <h1>
            Welcome back, <span className="gradient-text">{user?.name}</span>
          </h1>
          <p className="muted">
            Access level:{' '}
            <span className={`role-chip ${user?.role?.toLowerCase()}`}>{user?.role}</span>
            {' · '}
            {isAdmin && stats
              ? `${stats.totalMessages} messages exchanged across ${stats.totalGroups} groups.`
              : groupsLoading
                ? 'Loading your groups...'
                : `You have ${groups.length} active group${groups.length === 1 ? '' : 's'}.`}
          </p>
          <div className="header-actions">
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}>
              <Link to="/chat" className="btn btn-primary btn-glow">
                <MessageSquare size={15} />
                <span>Open Group Chat</span>
              </Link>
            </motion.div>
            <motion.button
              type="button"
              className="btn btn-secondary"
              onClick={() => loadData(true)}
              disabled={refreshing}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
              <span>Refresh</span>
            </motion.button>
          </div>
        </div>

        <div className="hero-orb-wrap">
          <Scene3D variant="orb" />
        </div>
      </motion.section>

      {isAdmin && (
        <motion.section
          className="stats-grid"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {statItems.map(({ label, value, icon: Icon, tone, live }) => (
            <motion.div key={label} variants={itemVariants}>
              <Tilt3D maxTilt={10} scale={1.03} className="stat-card glass-panel">
                <div className={`stat-icon ${tone}`}>
                  <Icon size={22} />
                </div>
                <div>
                  <span className="stat-label">
                    {label}
                    {live && <span className="presence-dot online pulse-ring" />}
                  </span>
                  <strong className="stat-value">{value}</strong>
                </div>
              </Tilt3D>
            </motion.div>
          ))}
        </motion.section>
      )}

      <div className="dashboard-grid">
        <section className="page-card glass-panel">
          <div className="card-header">
            <h2>Team Presence</h2>
            <span className="muted small">{usersLoading ? '...' : `${liveOnlineCount} online`}</span>
          </div>
          {usersLoading && liveUsers.length === 0 ? (
            <SkeletonRows count={3} />
          ) : liveUsers.length === 0 ? (
            <p className="muted small">No team members found yet.</p>
          ) : (
            <div className="presence-list">
              {liveUsers.map((u) => (
                <PresenceRow
                  key={u.id}
                  member={u}
                  isYou={u.id === user?.id}
                  nowMs={nowMs}
                />
              ))}
            </div>
          )}
        </section>

        <section className="page-card glass-panel">
          <div className="card-header">
            <h2>Your Chat Groups</h2>
            <Link to="/chat" className="small with-icon">
              <span>View all</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
          {groupsLoading && groups.length === 0 ? (
            <SkeletonRows count={3} />
          ) : groups.length === 0 ? (
            <p className="muted small">No groups yet. Head to Group Chat to create one.</p>
          ) : (
            <div className="group-summary-list">
              {groups.slice(0, 6).map((g) => (
                <GroupSummaryItem key={g.id} group={g} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
