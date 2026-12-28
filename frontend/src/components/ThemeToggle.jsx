import { AnimatePresence, motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <motion.button
      type="button"
      onClick={toggleTheme}
      className={`theme-toggle ${isDark ? 'is-dark' : 'is-light'} ${className}`}
      aria-label={isDark ? 'Switch to light white & gold theme' : 'Switch to dark black & gold theme'}
      title={isDark ? 'Light (White & Gold)' : 'Dark (Black & Gold)'}
      whileHover={{ scale: 1.07 }}
      whileTap={{ scale: 0.92 }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            className="theme-toggle-icon"
            initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
          >
            <Sun size={16} strokeWidth={2.1} />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            className="theme-toggle-icon"
            initial={{ rotate: 90, scale: 0.4, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: -90, scale: 0.4, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
          >
            <Moon size={16} strokeWidth={2.1} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
