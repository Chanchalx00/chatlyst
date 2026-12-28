import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutDashboard, LogOut, Menu, MessageSquare, Shield, Wifi, WifiOff, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../lib/time';
import Scene3D from './Scene3DLazy';
import Logo from './Logo';
import Footer from './Footer';
import ThemeToggle from './ThemeToggle';

export default function Layout() {
  const { user, logout, socketConnected } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    setMenuOpen(false);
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

  const isChatRoute = location.pathname.startsWith('/chat');

  return (
    <div className={`app-shell ${isChatRoute ? 'chat-mode' : ''}`}>
      <div className="aurora-bg" aria-hidden="true">
        <span className="aurora-blob a1" />
        <span className="aurora-blob a2" />
        <span className="aurora-blob a3" />
      </div>
      <Scene3D variant="ambient" />

      {/* Mobile Top Header */}
      <header className="mobile-topbar glass-panel">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        <Logo size={30} showWordmark />
        <ThemeToggle />
      </header>

      {/* Mobile Drawer Backdrop */}
      {menuOpen && (
        <div
          className="mobile-drawer-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar glass-panel ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <Logo size={40} showWordmark subtitle="Team Workspace" />
          <div className="sidebar-brand-actions">
            <ThemeToggle />
            <button
              type="button"
              className="icon-btn mobile-close-btn"
              onClick={() => setMenuOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = location.pathname.startsWith(to);
            return (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMenuOpen(false)}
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
            className={`route-stage ${isChatRoute ? 'chat-stage' : ''}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
            {!isChatRoute && <Footer />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
