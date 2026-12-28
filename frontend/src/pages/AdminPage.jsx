import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { cachedGet, getCached, invalidateCache } from '../lib/cache';
import { useAuth } from '../context/AuthContext';
import PresenceBadge from '../components/PresenceBadge';
import useDocumentTitle from '../hooks/useDocumentTitle';

export default function AdminPage() {
  useDocumentTitle('Admin Panel', 'Manage Chatlyst user roles, online activity, and groups.');
  const { user: currentUser, presenceMap, mergePresence, nowMs } = useAuth();
  const [users, setUsers] = useState(() => getCached('/api/admin/users')?.data ?? []);
  const [groups, setGroups] = useState(() => getCached('/api/admin/groups')?.data ?? []);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(() => !getCached('/api/admin/users'));

  const loadAdminData = async () => {
    setError('');
    try {
      const [usersData, groupsData] = await Promise.all([
        cachedGet('/api/admin/users', { ttlMs: 20000 }),
        cachedGet('/api/admin/groups', { ttlMs: 20000 }),
      ]);
      setUsers(usersData);
      setGroups(groupsData);
      usersData.forEach((u) => mergePresence(u));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load admin data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeRole = async (targetUser, nextRole) => {
    setError('');
    try {
      const { data } = await api.patch(`/api/admin/users/${targetUser.id}/role`, { role: nextRole });
      setUsers((prev) => prev.map((u) => (u.id === data.id ? data : u)));
      invalidateCache('/api/admin/users');
      invalidateCache('/api/users');
      mergePresence(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update role.'));
    }
  };

  const deleteUser = async (targetUser) => {
    if (!window.confirm(`Delete user "${targetUser.name}" (${targetUser.email})?`)) return;
    setError('');
    try {
      await api.delete(`/api/admin/users/${targetUser.id}`);
      invalidateCache('/api/admin/users');
      invalidateCache('/api/users');
      invalidateCache('/api/dashboard/stats');
      setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete user.'));
    }
  };

  const deleteGroup = async (group) => {
    if (!window.confirm(`Delete group "${group.name}"?`)) return;
    setError('');
    try {
      await api.delete(`/api/admin/groups/${group.id}`);
      invalidateCache('/api/admin/groups');
      invalidateCache('/api/groups');
      invalidateCache('/api/dashboard/stats');
      setGroups((prev) => prev.filter((g) => g.id !== group.id));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete group.'));
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="with-icon">
            <Shield size={26} className="accent-purple" />
            <span className="gradient-text">Admin Panel</span>
          </h1>
          <p className="muted">Manage user roles, monitor online activity, and moderate groups</p>
        </div>
      </header>

      {error && <div className="alert-error">{error}</div>}

      <motion.section
        className="page-card glass-panel shimmer-border"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h2>Users ({users.length})</h2>
        {loading ? (
          <p className="muted">Loading users...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const live = { ...u, ...(presenceMap[u.id] || {}) };
                  const isSelf = live.id === currentUser?.id;
                  return (
                    <tr key={live.id}>
                      <td>
                        <strong>
                          {live.name}
                          {isSelf && <span className="you-tag"> (You)</span>}
                        </strong>
                      </td>
                      <td className="muted">{live.email}</td>
                      <td>
                        <select
                          value={live.role}
                          disabled={isSelf}
                          onChange={(e) => changeRole(live, e.target.value)}
                        >
                          <option value="USER">USER</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                      <td>
                        <PresenceBadge user={live} nowMs={nowMs} isYou={isSelf} />
                      </td>
                      <td>
                        {!isSelf ? (
                          <motion.button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => deleteUser(live)}
                            whileHover={{ scale: 1.04 }}
                            whileTap={{ scale: 0.95 }}
                          >
                            <Trash2 size={14} />
                            <span>Delete</span>
                          </motion.button>
                        ) : (
                          <span className="muted small">You</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </motion.section>

      <motion.section
        className="page-card glass-panel"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.08 }}
      >
        <h2>All Groups ({groups.length})</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Group</th>
                <th>Owner</th>
                <th>Members</th>
                <th>Messages</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td>
                    <strong>{g.name}</strong>
                    <div className="muted small">{g.description}</div>
                  </td>
                  <td>{g.createdBy?.name}</td>
                  <td>{g.memberCount}</td>
                  <td>{g.messageCount}</td>
                  <td>
                    <motion.button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => deleteGroup(g)}
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <Trash2 size={14} />
                      <span>Delete</span>
                    </motion.button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.section>
    </div>
  );
}
