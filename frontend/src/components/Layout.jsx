import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutDashboard, LogOut, MessageSquare, Shield, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../lib/time';
import Scene3D from './Scene3D';
import Logo from './Logo';
import Footer from './Footer';
import ThemeToggle from './ThemeToggle';

export default function Layout() {
  const { user, logout, socketConnected } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/chat', label: 'Group Chat', icon: MessageSquare },
    ...(user?.role === 'ADMIN'
      ? [{ to: '/admin', label: 'Admin Panel', icon: Shield }]
      : []),
  ];

  return (
    <div className="app-shell">
      <div className="aurora-bg" aria-hidden="true">
        <span className="aurora-blob a1" />
        <span className="aurora-blob a2" />
        <span className="aurora-blob a3" />
      </div>
      <Scene3D variant="ambient" />

      <aside className="sidebar glass-panel">
        <div className="brand">
          <Logo size={40} showWordmark subtitle="Team Workspace" />
          <ThemeToggle />
        </div>

        <nav className="nav-list">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = location.pathname.startsWith(to);
            return (
              <NavLink
                key={to}
                to={to}
                className={`nav-item ${active ? 'active' : ''}`}
              >
                {active && (
                  <motion.span
                    layoutId="navActivePill"
                    className="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
                <Icon size={18} className="nav-icon" />
                <span className="nav-label">{label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className={`ws-status ${socketConnected ? 'connected' : 'disconnected'}`}>
            <span className={`ws-dot ${socketConnected ? 'connected' : 'disconnected'}`} />
            {socketConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
            <span>{socketConnected ? 'Realtime live' : 'Connecting...'}</span>
          </div>

          <div className="user-box">
            <div className="avatar">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.name} className="avatar-img" referrerPolicy="no-referrer" />
              ) : (
                getInitials(user?.name)
              )}
              <span className="avatar-dot online pulse-ring" />
            </div>
            <div className="user-meta">
              <strong className="truncate">{user?.name}</strong>
              <span className={`role-chip ${user?.role?.toLowerCase()}`}>{user?.role}</span>
            </div>
          </div>

          <motion.button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={handleLogout}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </motion.button>

          <div className="sidebar-credit">
            Made with <span className="heart-emoji" aria-label="love">♥</span> by <strong>Chanchal Chourasiya</strong>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            className="route-stage"
            initial={{ opacity: 0, y: 14, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
            {!location.pathname.startsWith('/chat') && <Footer />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
