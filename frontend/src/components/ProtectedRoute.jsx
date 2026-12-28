import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, requiredRole }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="full-center">
        <div className="spinner" />
        <p className="muted">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return (
      <div className="page-card">
        <h2>Access Denied</h2>
        <p className="muted">
          This page requires the <strong>{requiredRole}</strong> role. You are signed in as{' '}
          <strong>{user.role}</strong>.
        </p>
      </div>
    );
  }

  return children;
}
