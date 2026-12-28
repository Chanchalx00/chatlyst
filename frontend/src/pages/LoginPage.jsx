import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, Mail, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../api/client';
import Scene3D from '../components/Scene3DLazy';
import Tilt3D from '../components/Tilt3D';
import Logo from '../components/Logo';
import Footer from '../components/Footer';
import ThemeToggle from '../components/ThemeToggle';
import GoogleSignInButton from '../components/GoogleSignInButton';
import useDocumentTitle from '../hooks/useDocumentTitle';

export default function LoginPage() {
  useDocumentTitle('Sign In', 'Sign in to Chatlyst — real-time group chat, media sharing, and role-based workspace.');
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Login failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPass) => {
    setEmail(demoEmail);
    setPassword(demoPass);
  };

  const handleGoogleCredential = async (credential) => {
    setError('');
    setSubmitting(true);
    try {
      await loginWithGoogle(credential);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Google sign-in failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="aurora-bg" aria-hidden="true">
        <span className="aurora-blob a1" />
        <span className="aurora-blob a2" />
        <span className="aurora-blob a3" />
      </div>
      <Scene3D variant="hero" />
      <div className="auth-theme-toggle">
        <ThemeToggle />
      </div>

      <div className="auth-grid">
        <motion.div
          className="auth-showcase"
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="hero-badge">
            <Sparkles size={14} />
            <span>Welcome to Chatlyst</span>
          </span>
          <h1 className="hero-headline">
            Collaborate in <span className="gradient-text">real time</span> with role-based control.
          </h1>
          <p className="hero-sub">
            Secure JWT login, group chat powered by WebSocket STOMP, instant media sharing, and live online duration tracking — built on Spring Boot &amp; MySQL.
          </p>
          <div className="feature-pills">
            <span>Role-Based Auth</span>
            <span>WebSocket Groups</span>
            <span>Media Sharing</span>
            <span>Live Presence</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 26, rotateX: 10 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          <Tilt3D maxTilt={6} scale={1.01} className="auth-card glass-panel shimmer-border">
            <div className="auth-header">
              <Logo size={58} className="centered" />
              <h2>Sign in to Chatlyst</h2>
              <p className="muted">Enter your credentials to enter the workspace</p>
            </div>

            <form onSubmit={handleSubmit} className="form-stack">
              {error && <div className="alert-error">{error}</div>}

              <label className="field">
                <span>Email</span>
                <div className="input-icon">
                  <Mail size={16} />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </label>

              <label className="field">
                <span>Password</span>
                <div className="input-icon">
                  <Lock size={16} />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                </div>
              </label>

              <motion.button
                type="submit"
                className="btn btn-primary btn-full btn-glow"
                disabled={submitting}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </motion.button>

              <div className="auth-divider">
                <span />
                <small>OR</small>
                <span />
              </div>

              <GoogleSignInButton
                mode="signin"
                onCredential={handleGoogleCredential}
                onError={setError}
              />
            </form>

            <div className="demo-box">
              <span className="small muted">Quick demo accounts:</span>
              <div className="demo-buttons">
                <motion.button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => fillDemo('admin@chatlyst.local', 'admin123')}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  Admin Demo
                </motion.button>
                <motion.button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => fillDemo('user@chatlyst.local', 'user123')}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  User Demo
                </motion.button>
              </div>
            </div>

            <p className="auth-footer muted">
              Need an account? <Link to="/register">Create one</Link>
            </p>
          </Tilt3D>
        </motion.div>
      </div>
      <Footer className="auth-screen-footer" />
    </div>
  );
}
