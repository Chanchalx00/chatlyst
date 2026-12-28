import { Heart } from 'lucide-react';
import Logo from './Logo';

export default function Footer({ compact = false, className = '' }) {
  const year = new Date().getFullYear();

  return (
    <footer className={`site-footer ${compact ? 'compact' : ''} ${className}`}>
      <div className="site-footer-left">
        <Logo size={compact ? 18 : 22} />
        <span className="site-footer-brand">Chatlyst</span>
        <span className="site-footer-sep" aria-hidden="true">·</span>
        <span className="muted">© {year}</span>
      </div>
      <div className="site-footer-credit">
        <span>Made with</span>
        <Heart
          size={compact ? 12 : 14}
          className="heart-icon"
          fill="currentColor"
          aria-label="love"
        />
        <span>by</span>
        <strong>Chanchal Chourasiya</strong>
      </div>
    </footer>
  );
}
