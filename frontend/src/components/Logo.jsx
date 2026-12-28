import { motion } from 'framer-motion';

export default function Logo({ size = 40, showWordmark = false, subtitle = '', className = '' }) {
  return (
    <div className={`chatlyst-logo ${className}`}>
      <motion.div
        className="chatlyst-logo-mark"
        style={{ width: size, height: size }}
        whileHover={{ rotateY: 18, scale: 1.06 }}
        transition={{ type: 'spring', stiffness: 280, damping: 18 }}
      >
        <img
          src="/logo.svg"
          alt="Chatlyst logo"
          width={size}
          height={size}
          draggable="false"
        />
      </motion.div>
      {showWordmark && (
        <div className="chatlyst-logo-text">
          <strong className="brand-title gradient-text">Chatlyst</strong>
          {subtitle && <small>{subtitle}</small>}
        </div>
      )}
    </div>
  );
}
