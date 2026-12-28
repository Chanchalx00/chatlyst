import { useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';

export default function CreateGroupModal({ users, currentUserId, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const candidates = users.filter((u) => u.id !== currentUserId);

  const toggleMember = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/api/groups', {
        name: name.trim(),
        description: description.trim(),
        memberIds: selectedIds,
      });
      onCreated(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create group.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Create Group"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="modal-card glass-panel"
        initial={{ opacity: 0, scale: 0.88, rotateX: 16, y: 24 }}
        animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, rotateX: -8, y: 12 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      >
        <div className="modal-header">
          <h3>Create New Group</h3>
          <motion.button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close"
            whileHover={{ rotate: 90, scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
          >
            <X size={18} />
          </motion.button>
        </div>

        <form onSubmit={handleSubmit} className="form-stack">
          {error && <div className="alert-error">{error}</div>}

          <label className="field">
            <span>Group Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Engineering Team"
              minLength={2}
              maxLength={120}
              required
            />
          </label>

          <label className="field">
            <span>Description (optional)</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this group about?"
              maxLength={400}
            />
          </label>

          <div className="field">
            <span>Add Members ({selectedIds.length} selected)</span>
            <div className="member-picker">
              {candidates.length === 0 ? (
                <p className="muted small">No other users registered yet.</p>
              ) : (
                candidates.map((u) => (
                  <label key={u.id} className="member-check">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(u.id)}
                      onChange={() => toggleMember(u.id)}
                    />
                    <span className="member-check-info">
                      <strong>{u.name}</strong>
                      <small>{u.email}</small>
                    </span>
                    <span className={`role-chip ${u.role.toLowerCase()}`}>{u.role}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="modal-actions">
            <motion.button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              Cancel
            </motion.button>
            <motion.button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              {submitting ? 'Creating...' : 'Create Group'}
            </motion.button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
