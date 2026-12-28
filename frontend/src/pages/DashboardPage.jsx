import { useEffect, useMemo, useState } from 'react';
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
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import PresenceBadge from '../components/PresenceBadge';
import Scene3D from '../components/Scene3D';
import Tilt3D from '../components/Tilt3D';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { getInitials } from '../lib/time';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.07 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 18, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 280, damping: 24 },
  },
};

export default function DashboardPage() {
  useDocumentTitle('Dashboard', 'Chatlyst overview — live online team members, groups, messages, and shared media.');
  const { user, presenceMap, mergePresence, nowMs } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const requests = [api.get('/api/users'), api.get('/api/groups')];
      if (isAdmin) requests.push(api.get('/api/dashboard/stats'));
      const [usersRes, groupsRes, statsRes] = await Promise.all(requests);
      setUsers(usersRes.data);
      setGroups(groupsRes.data);
      if (statsRes) setStats(statsRes.data);
      usersRes.data.forEach((u) => mergePresence(u));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const liveUsers = useMemo(() => {
    return users
      .map((u) => ({ ...u, ...(presenceMap[u.id] || {}) }))
      .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  }, [users, presenceMap]);

  const liveOnlineCount = liveUsers.filter((u) => u.online).length;

  const statItems = [
    {
      label: 'Total Users',
      value: stats ? stats.totalUsers : '—',
      icon: Users,
      tone: 'blue',
    },
    {
      label: 'Online Now',
      value: liveUsers.length ? liveOnlineCount : (stats?.onlineUsers ?? '—'),
      icon: Activity,
      tone: 'green',
      live: true,
    },
    {
      label: 'Active Groups',
      value: stats ? stats.totalGroups : '—',
      icon: MessagesSquare,
      tone: 'purple',
    },
    {
      label: 'Media Shared',
      value: stats ? stats.mediaFilesShared : '—',
      icon: FileImage,
      tone: 'amber',
    },
  ];

  return (
    <div className="page">
      <motion.section
        className="hero-banner glass-panel shimmer-border"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="hero-banner-copy">
          <span className="hero-badge">
            <span className="presence-dot online pulse-ring" />
            <span>{liveOnlineCount} teammate{liveOnlineCount === 1 ? '' : 's'} active right now</span>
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
              onClick={loadData}
              disabled={loading}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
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

      <motion.div
        className="dashboard-grid"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.section className="page-card glass-panel" variants={itemVariants}>
          <div className="card-header">
            <h2>Team Presence</h2>
            <span className="muted small">{liveOnlineCount} online</span>
          </div>
          {loading ? (
            <p className="muted">Loading team status...</p>
          ) : (
            <div className="presence-list">
              {liveUsers.map((u, idx) => (
                <motion.div
                  key={u.id}
                  className="presence-row"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.04, type: 'spring', stiffness: 280, damping: 26 }}
                  whileHover={{ x: 4 }}
                >
                  <div className="avatar sm">
                    {getInitials(u.name)}
                    <span className={`avatar-dot ${u.online ? 'online pulse-ring' : 'offline'}`} />
                  </div>
                  <div className="presence-row-meta">
                    <div className="presence-row-title">
                      <strong>{u.name}</strong>
                      <span className={`role-chip ${u.role.toLowerCase()}`}>{u.role}</span>
                    </div>
                    <PresenceBadge user={u} nowMs={nowMs} showTotal />
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.section>

        <motion.section className="page-card glass-panel" variants={itemVariants}>
          <div className="card-header">
            <h2>Your Chat Groups</h2>
            <Link to="/chat" className="small with-icon">
              <span>View all</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
          {groups.length === 0 ? (
            <p className="muted">No groups yet. Head to Group Chat to create one.</p>
          ) : (
            <div className="group-summary-list">
              {groups.slice(0, 6).map((g, idx) => (
                <motion.div
                  key={g.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                >
                  <Tilt3D maxTilt={6} scale={1.015}>
                    <Link to={`/chat?group=${g.id}`} className="group-summary-item">
                      <div>
                        <strong>{g.name}</strong>
                        <p className="muted small">{g.description || 'No description'}</p>
                      </div>
                      <div className="group-summary-counts">
                        <span>{g.memberCount} members</span>
                        <span>{g.messageCount} msgs</span>
                      </div>
                    </Link>
                  </Tilt3D>
                </motion.div>
              ))}
            </div>
          )}
        </motion.section>
      </motion.div>
    </div>
  );
}
