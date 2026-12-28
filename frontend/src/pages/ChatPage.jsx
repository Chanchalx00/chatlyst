import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Paperclip,
  Plus,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getStompClient } from '../lib/socket';
import { formatMessageTime, getInitials } from '../lib/time';
import CreateGroupModal from '../components/CreateGroupModal';
import MediaPreview from '../components/MediaPreview';
import PresenceBadge from '../components/PresenceBadge';
import Footer from '../components/Footer';
import useDocumentTitle from '../hooks/useDocumentTitle';

export default function ChatPage() {
  useDocumentTitle('Group Chat', 'Chatlyst real-time group messaging with instant media file sharing and live presence.');
  const { user, socketConnected, presenceMap, mergePresence, nowMs } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [groups, setGroups] = useState([]);
  const [users, setUsers] = useState([]);
  const [activeGroupId, setActiveGroupId] = useState(() => {
    const id = Number(searchParams.get('group'));
    return Number.isFinite(id) && id > 0 ? id : null;
  });
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [pendingFile, setPendingFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showMembers, setShowMembers] = useState(true);
  const [addMemberId, setAddMemberId] = useState('');
  const [error, setError] = useState('');

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  const loadSidebar = useCallback(async () => {
    const [groupsRes, usersRes] = await Promise.all([
      api.get('/api/groups'),
      api.get('/api/users'),
    ]);
    setGroups(groupsRes.data);
    setUsers(usersRes.data);
    usersRes.data.forEach((u) => mergePresence(u));
    setActiveGroupId((prev) => {
      if (prev && groupsRes.data.some((g) => g.id === prev)) return prev;
      return groupsRes.data[0]?.id ?? null;
    });
  }, [mergePresence]);

  useEffect(() => {
    loadSidebar().catch((err) => setError(getErrorMessage(err, 'Failed to load chat data.')));
  }, [loadSidebar]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) || null,
    [groups, activeGroupId]
  );

  useEffect(() => {
    if (!activeGroupId) {
      setMessages([]);
      return;
    }
    setSearchParams({ group: String(activeGroupId) }, { replace: true });
    let cancelled = false;
    api
      .get(`/api/groups/${activeGroupId}/messages`)
      .then(({ data }) => {
        if (!cancelled) setMessages(data);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, 'Failed to load messages.'));
      });
    return () => {
      cancelled = true;
    };
  }, [activeGroupId, setSearchParams]);

  useEffect(() => {
    const client = getStompClient();
    if (!activeGroupId || !socketConnected || !client?.connected) return;

    const sub = client.subscribe(`/topic/groups/${activeGroupId}`, (frame) => {
      try {
        const incoming = JSON.parse(frame.body);
        setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
        setGroups((prev) =>
          prev.map((g) =>
            g.id === incoming.groupId
              ? { ...g, messageCount: g.messageCount + 1, lastMessage: incoming }
              : g
          )
        );
      } catch {
        // ignore invalid message
      }
    });

    return () => sub.unsubscribe();
  }, [activeGroupId, socketConnected]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeGroupId]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setError('File exceeds 25 MB limit.');
      e.target.value = '';
      return;
    }
    setError('');
    setPendingFile(file);
  };

  const clearPendingFile = () => {
    setPendingFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeGroupId || sending) return;
    const trimmed = text.trim();
    if (!trimmed && !pendingFile) return;

    setError('');
    setSending(true);
    try {
      let payload = { content: trimmed, type: 'TEXT' };

      if (pendingFile) {
        setUploading(true);
        const formData = new FormData();
        formData.append('file', pendingFile);
        const { data: uploaded } = await api.post('/api/files/upload', formData);
        setUploading(false);
        payload = {
          content: trimmed,
          type: uploaded.messageType,
          mediaUrl: uploaded.url,
          mediaName: uploaded.fileName,
          mediaContentType: uploaded.contentType,
          mediaSize: uploaded.size,
        };
      }

      const { data: saved } = await api.post(`/api/groups/${activeGroupId}/messages`, payload);
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      setText('');
      clearPendingFile();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to send message.'));
    } finally {
      setUploading(false);
      setSending(false);
    }
  };

  const handleGroupCreated = (group) => {
    setGroups((prev) => [group, ...prev]);
    setActiveGroupId(group.id);
    setShowCreate(false);
  };

  const canManageGroup = useMemo(() => {
    if (!activeGroup || !user) return false;
    if (user.role === 'ADMIN') return true;
    if (activeGroup.createdBy?.id === user.id) return true;
    return Boolean(activeGroup.members?.some((m) => m.user.id === user.id && m.groupAdmin));
  }, [activeGroup, user]);

  const nonMembers = useMemo(() => {
    if (!activeGroup) return [];
    const memberIds = new Set((activeGroup.members || []).map((m) => m.user.id));
    return users.filter((u) => !memberIds.has(u.id));
  }, [activeGroup, users]);

  const handleAddMember = async () => {
    if (!activeGroupId || !addMemberId) return;
    try {
      const { data } = await api.post(`/api/groups/${activeGroupId}/members`, {
        userId: Number(addMemberId),
      });
      setGroups((prev) => prev.map((g) => (g.id === data.id ? data : g)));
      setAddMemberId('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to add member.'));
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!activeGroupId) return;
    try {
      const { data } = await api.delete(`/api/groups/${activeGroupId}/members/${memberId}`);
      setGroups((prev) => prev.map((g) => (g.id === data.id ? data : g)));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to remove member.'));
    }
  };

  const handleDeleteGroup = async () => {
    if (!activeGroup || !window.confirm(`Delete group "${activeGroup.name}" and all its messages?`)) {
      return;
    }
    try {
      await api.delete(`/api/groups/${activeGroup.id}`);
      const remaining = groups.filter((g) => g.id !== activeGroup.id);
      setGroups(remaining);
      setActiveGroupId(remaining[0]?.id ?? null);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete group.'));
    }
  };

  return (
    <div className="chat-layout">
      <aside className="chat-sidebar glass-panel">
        <div className="chat-sidebar-header">
          <h2>Groups</h2>
          <motion.button
            type="button"
            className="icon-btn primary"
            onClick={() => setShowCreate(true)}
            title="Create Group"
            whileHover={{ scale: 1.1, rotate: 90 }}
            whileTap={{ scale: 0.92 }}
          >
            <Plus size={18} />
          </motion.button>
        </div>

        <div className="group-list">
          {groups.length === 0 ? (
            <p className="muted small pad">No groups yet. Click + to create one.</p>
          ) : (
            groups.map((g) => (
              <motion.button
                key={g.id}
                type="button"
                className={`group-item ${g.id === activeGroupId ? 'active' : ''}`}
                onClick={() => setActiveGroupId(g.id)}
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.98 }}
              >
                <div className="group-avatar">{getInitials(g.name)}</div>
                <div className="group-item-meta">
                  <div className="group-item-top">
                    <strong>{g.name}</strong>
                    <small>{g.memberCount}</small>
                  </div>
                  <p className="muted small truncate">
                    {g.lastMessage
                      ? g.lastMessage.content || `📎 ${g.lastMessage.mediaName || g.lastMessage.type}`
                      : g.description || 'No messages yet'}
                  </p>
                </div>
              </motion.button>
            ))
          )}
        </div>
      </aside>

      <section className="chat-main">
        {!activeGroup ? (
          <div className="full-center">
            <p className="muted">Select or create a group to start real-time chatting.</p>
            <motion.button
              type="button"
              className="btn btn-primary btn-glow"
              onClick={() => setShowCreate(true)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <Plus size={16} />
              <span>Create Group</span>
            </motion.button>
          </div>
        ) : (
          <>
            <header className="chat-header glass-panel">
              <div>
                <h2>{activeGroup.name}</h2>
                <p className="muted small">
                  {activeGroup.description || `${activeGroup.memberCount} members`}
                </p>
              </div>
              <div className="header-actions">
                <motion.button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowMembers((v) => !v)}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                >
                  <Users size={15} />
                  <span>{activeGroup.memberCount} Members</span>
                </motion.button>
                {canManageGroup && (
                  <motion.button
                    type="button"
                    className="btn btn-danger"
                    onClick={handleDeleteGroup}
                    title="Delete group"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Trash2 size={15} />
                  </motion.button>
                )}
              </div>
            </header>

            {error && <div className="alert-error margin">{error}</div>}

            <div className="chat-messages">
              {messages.length === 0 ? (
                <p className="muted small center">No messages yet. Say hello or share a file!</p>
              ) : (
                <AnimatePresence initial={false}>
                  {messages.map((m) => {
                    const isMine = m.sender?.id === user?.id;
                    return (
                      <motion.div
                        key={m.id}
                        className={`msg-row ${isMine ? 'mine' : ''}`}
                        initial={{ opacity: 0, y: 14, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                      >
                        {!isMine && <div className="avatar sm">{getInitials(m.sender?.name)}</div>}
                        <div className={`msg-bubble ${isMine ? 'mine' : ''}`}>
                          <div className="msg-meta">
                            <strong>{isMine ? 'You' : m.sender?.name}</strong>
                            <span>{formatMessageTime(m.createdAt)}</span>
                          </div>
                          <MediaPreview message={m} />
                          {m.content && <p className="msg-text">{m.content}</p>}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
              <div ref={messagesEndRef} />
            </div>

            <AnimatePresence>
              {pendingFile && (
                <motion.div
                  className="pending-file-bar"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                >
                  <Paperclip size={15} />
                  <span>
                    Ready to send: <strong>{pendingFile.name}</strong>
                  </span>
                  <button type="button" className="icon-btn" onClick={clearPendingFile}>
                    <X size={15} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <form className="chat-composer glass-panel" onSubmit={handleSend}>
              <input ref={fileInputRef} type="file" hidden onChange={handleFileChange} />
              <motion.button
                type="button"
                className="icon-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Attach image, video, audio, or document"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
              >
                <Paperclip size={19} />
              </motion.button>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={pendingFile ? 'Add a caption (optional)...' : 'Type a message...'}
                className="composer-input"
              />
              <motion.button
                type="submit"
                className="btn btn-primary btn-glow"
                disabled={sending || (!text.trim() && !pendingFile)}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
              >
                <Send size={16} />
                <span>{uploading ? 'Uploading...' : 'Send'}</span>
              </motion.button>
            </form>
            <Footer compact className="chat-footer" />
          </>
        )}
      </section>

      <AnimatePresence>
        {activeGroup && showMembers && (
          <motion.aside
            className="members-panel glass-panel"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          >
            <h3>Members</h3>
            <div className="presence-list">
              {(activeGroup.members || []).map((m) => {
                const liveUser = { ...m.user, ...(presenceMap[m.user.id] || {}) };
                return (
                  <div key={m.user.id} className="member-item">
                    <div className="avatar sm">
                      {getInitials(liveUser.name)}
                      <span className={`avatar-dot ${liveUser.online ? 'online pulse-ring' : 'offline'}`} />
                    </div>
                    <div className="member-item-meta">
                      <div className="presence-row-title">
                        <strong className="truncate">{liveUser.name}</strong>
                        {m.groupAdmin && <span className="role-chip admin">HOST</span>}
                      </div>
                      <PresenceBadge user={liveUser} nowMs={nowMs} />
                    </div>
                    {canManageGroup && m.user.id !== user?.id && (
                      <button
                        type="button"
                        className="icon-btn"
                        title="Remove member"
                        onClick={() => handleRemoveMember(m.user.id)}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {canManageGroup && nonMembers.length > 0 && (
              <div className="add-member-box">
                <label className="small muted">Add member</label>
                <div className="add-member-row">
                  <select value={addMemberId} onChange={(e) => setAddMemberId(e.target.value)}>
                    <option value="">Select user...</option>
                    {nonMembers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!addMemberId}
                    onClick={handleAddMember}
                  >
                    <UserPlus size={15} />
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCreate && (
          <CreateGroupModal
            users={users}
            currentUserId={user?.id}
            onClose={() => setShowCreate(false)}
            onCreated={handleGroupCreated}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
