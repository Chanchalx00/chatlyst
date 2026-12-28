import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, Mail, Sparkles, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../api/client';
import Scene3D from '../components/Scene3DLazy';
import Tilt3D from '../components/Tilt3D';
import Logo from '../components/Logo';
import Footer from '../components/Footer';
import ThemeToggle from '../components/ThemeToggle';
import GoogleSignInButton from '../components/GoogleSignInButton';
import useDocumentTitle from '../hooks/useDocumentTitle';

export default function RegisterPage() {
  useDocumentTitle('Create Account', 'Create your Chatlyst account and join real-time group chat rooms.');
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(name, email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Registration failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = async (credential) => {
    setError('');
    setSubmitting(true);
    try {
      await loginWithGoogle(credential);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Google sign-up failed.'));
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
            <span>Join the Workspace</span>
          </span>
          <h1 className="hero-headline">
            Launch your <span className="gradient-text">real-time</span> hub in seconds.
          </h1>
          <p className="hero-sub">
            New accounts automatically join the General group with the USER role. Admins can promote roles and moderate groups from the Admin Panel.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 26, rotateX: 10 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          <Tilt3D maxTilt={6} scale={1.01} className="auth-card glass-panel shimmer-border">
            <div className="auth-header">
              <Logo size={58} className="centered" />
              <h2>Create your account</h2>
              <p className="muted">Join Chatlyst — new accounts start with USER role</p>
            </div>

            <form onSubmit={handleSubmit} className="form-stack">
              {error && <div className="alert-error">{error}</div>}

              <label className="field">
                <span>Full Name</span>
                <div className="input-icon">
                  <User size={16} />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jane Doe"
                    minLength={2}
                    required
                  />
                </div>
              </label>

              <label className="field">
                <span>Email</span>
                <div className="input-icon">
                  <Mail size={16} />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jane@example.com"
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
                    placeholder="Min 6 characters"
                    minLength={6}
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
                {submitting ? 'Creating account...' : 'Create Account'}
              </motion.button>

              <div className="auth-divider">
                <span />
                <small>OR</small>
                <span />
              </div>

              <GoogleSignInButton
                mode="signup"
                onCredential={handleGoogleCredential}
                onError={setError}
              />
            </form>

            <p className="auth-footer muted">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </Tilt3D>
        </motion.div>
      </div>
      <Footer className="auth-screen-footer" />
    </div>
  );
}
