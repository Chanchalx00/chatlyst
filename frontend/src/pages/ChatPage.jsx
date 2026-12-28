import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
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
  const [mobileShowChat, setMobileShowChat] = useState(() => Boolean(Number(searchParams.get('group'))));
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [pendingFile, setPendingFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showMembers, setShowMembers] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 1080 : true
  );
  const [addMemberId, setAddMemberId] = useState('');
  const [error, setError] = useState('');
  const [typingUsers, setTypingUsers] = useState({});

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingStopTimerRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const typingExpiryTimersRef = useRef({});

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

  const emitTyping = useCallback((groupId, isTyping) => {
    const client = getStompClient();
    if (!groupId || !client?.connected) return;
    try {
      client.publish({
        destination: `/app/chat/${groupId}/typing`,
        body: JSON.stringify({ typing: isTyping }),
      });
    } catch {
      // ignore transient socket errors
    }
  }, []);

  useEffect(() => {
    if (!activeGroupId) {
      setMessages([]);
      return;
    }
    setSearchParams({ group: String(activeGroupId) }, { replace: true });
    setTypingUsers({});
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

  // Subscribe to messages AND typing events for the active group
  useEffect(() => {
    const client = getStompClient();
    if (!activeGroupId || !socketConnected || !client?.connected) return;

    const msgSub = client.subscribe(`/topic/groups/${activeGroupId}`, (frame) => {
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
        if (incoming.sender?.id) {
          setTypingUsers((prev) => {
            if (!prev[incoming.sender.id]) return prev;
            const next = { ...prev };
            delete next[incoming.sender.id];
            return next;
          });
        }
      } catch {
        // ignore invalid message
      }
    });

    const typingSub = client.subscribe(`/topic/groups/${activeGroupId}/typing`, (frame) => {
      try {
        const evt = JSON.parse(frame.body);
        if (!evt?.userId || evt.userId === user?.id) return;

        if (typingExpiryTimersRef.current[evt.userId]) {
          clearTimeout(typingExpiryTimersRef.current[evt.userId]);
          delete typingExpiryTimersRef.current[evt.userId];
        }

        if (evt.typing) {
          setTypingUsers((prev) => ({ ...prev, [evt.userId]: evt.name || 'Someone' }));
          typingExpiryTimersRef.current[evt.userId] = setTimeout(() => {
            setTypingUsers((prev) => {
              const next = { ...prev };
              delete next[evt.userId];
              return next;
            });
            delete typingExpiryTimersRef.current[evt.userId];
          }, 4000);
        } else {
          setTypingUsers((prev) => {
            if (!prev[evt.userId]) return prev;
            const next = { ...prev };
            delete next[evt.userId];
            return next;
          });
        }
      } catch {
        // ignore malformed typing event
      }
    });

    const expiryTimers = typingExpiryTimersRef.current;
    return () => {
      msgSub.unsubscribe();
      typingSub.unsubscribe();
      emitTyping(activeGroupId, false);
      Object.values(expiryTimers).forEach((t) => clearTimeout(t));
      Object.keys(expiryTimers).forEach((k) => delete expiryTimers[k]);
    };
  }, [activeGroupId, socketConnected, user?.id, emitTyping]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeGroupId]);

  const handleTextChange = (e) => {
    const val = e.target.value;
    setText(val);

    if (!activeGroupId) return;
    const now = Date.now();
    if (val.trim()) {
      if (now - lastTypingSentRef.current > 1500) {
        emitTyping(activeGroupId, true);
        lastTypingSentRef.current = now;
      }
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = setTimeout(() => {
        emitTyping(activeGroupId, false);
        lastTypingSentRef.current = 0;
      }, 2000);
    } else {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      emitTyping(activeGroupId, false);
      lastTypingSentRef.current = 0;
    }
  };

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    };
  }, []);

  const typingLabel = useMemo(() => {
    const names = Object.values(typingUsers);
    if (names.length === 0) return '';
    if (names.length === 1) return `${names[0]} is typing`;
    if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
    return `${names.length} people are typing`;
  }, [typingUsers]);

  const handleSelectGroup = (id) => {
    if (activeGroupId && activeGroupId !== id) {
      emitTyping(activeGroupId, false);
    }
    setActiveGroupId(id);
    setMobileShowChat(true);
  };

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

    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    emitTyping(activeGroupId, false);
    lastTypingSentRef.current = 0;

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
    setMobileShowChat(true);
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
      setMobileShowChat(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete group.'));
    }
  };

  return (
    <div className={`chat-layout ${mobileShowChat ? 'mobile-chat-open' : ''}`}>
      <aside className="chat-sidebar glass-panel">
        <div className="chat-sidebar-header">
          <h2>Groups</h2>
          <motion.button
            type="button"
            className="icon-btn primary"
            onClick={() => setShowCreate(true)}
            title="Create Group"
            whileHover={{ scale: 1.08 }}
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
              <button
                key={g.id}
                type="button"
                className={`group-item ${g.id === activeGroupId ? 'active' : ''}`}
                onClick={() => handleSelectGroup(g.id)}
              >
                <div className="group-avatar">{getInitials(g.name)}</div>
                <div className="group-item-meta">
                  <div className="group-item-top">
                    <strong className="truncate">{g.name}</strong>
                    <small>{g.memberCount}</small>
                  </div>
                  <p className="muted small truncate">
                    {g.lastMessage
                      ? g.lastMessage.content || `📎 ${g.lastMessage.mediaName || g.lastMessage.type}`
                      : g.description || 'No messages yet'}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      <section className="chat-main">
        {!activeGroup ? (
          <div className="full-center">
            <p className="muted">Select or create a group to start real-time chatting.</p>
            <button type="button" className="btn btn-primary btn-glow" onClick={() => setShowCreate(true)}>
              <Plus size={16} />
              <span>Create Group</span>
            </button>
          </div>
        ) : (
          <>
            <header className="chat-header glass-panel">
              <div className="chat-header-title">
                <button
                  type="button"
                  className="icon-btn mobile-back-btn"
                  onClick={() => setMobileShowChat(false)}
                  aria-label="Back to groups"
                >
                  <ArrowLeft size={17} />
                </button>
                <div className="chat-header-meta">
                  <h2 className="truncate">{activeGroup.name}</h2>
                  <p className="muted small truncate">
                    {typingLabel ? (
                      <span className="typing-header-text">{typingLabel}…</span>
                    ) : (
                      activeGroup.description || `${activeGroup.memberCount} members`
                    )}
                  </p>
                </div>
              </div>
              <div className="header-actions">
                <button
                  type="button"
                  className="btn btn-secondary chat-members-btn"
                  onClick={() => setShowMembers((v) => !v)}
                >
                  <Users size={15} />
                  <span className="hide-xs">{activeGroup.memberCount} Members</span>
                </button>
                {canManageGroup && (
                  <button
                    type="button"
                    className="btn btn-danger icon-pill"
                    onClick={handleDeleteGroup}
                    title="Delete group"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </header>

            {error && <div className="alert-error margin">{error}</div>}

            <div className="chat-messages">
              {messages.length === 0 ? (
                <p className="muted small center">No messages yet. Say hello or share a file!</p>
              ) : (
                messages.map((m) => {
                  const isMine = m.sender?.id === user?.id;
                  return (
                    <motion.div
                      key={m.id}
                      className={`msg-row ${isMine ? 'mine' : ''}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18 }}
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
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <AnimatePresence>
              {typingLabel && (
                <motion.div
                  className="typing-bar"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.18 }}
                >
                  <span className="typing-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span>{typingLabel}…</span>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {pendingFile && (
                <motion.div
                  className="pending-file-bar"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                >
                  <Paperclip size={15} />
                  <span className="truncate">
                    Ready: <strong>{pendingFile.name}</strong>
                  </span>
                  <button type="button" className="icon-btn" onClick={clearPendingFile}>
                    <X size={15} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <form className="chat-composer glass-panel" onSubmit={handleSend}>
              <input ref={fileInputRef} type="file" hidden onChange={handleFileChange} />
              <button
                type="button"
                className="icon-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Attach image, video, audio, or document"
              >
                <Paperclip size={19} />
              </button>
              <input
                type="text"
                value={text}
                onChange={handleTextChange}
                placeholder={pendingFile ? 'Add a caption...' : 'Type a message...'}
                className="composer-input"
              />
              <button
                type="submit"
                className="btn btn-primary btn-glow send-btn"
                disabled={sending || (!text.trim() && !pendingFile)}
                aria-label="Send message"
              >
                <Send size={16} />
                <span className="hide-xs">{uploading ? 'Uploading...' : 'Send'}</span>
              </button>
            </form>
            <Footer compact className="chat-footer" />
          </>
        )}
      </section>

      <AnimatePresence>
        {activeGroup && showMembers && (
          <>
            <div
              className="members-backdrop"
              onClick={() => setShowMembers(false)}
              aria-hidden="true"
            />
            <motion.aside
              className="members-panel glass-panel"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.22 }}
            >
              <div className="members-panel-header">
                <h3>Members ({activeGroup.memberCount})</h3>
                <button
                  type="button"
                  className="icon-btn members-close-btn"
                  onClick={() => setShowMembers(false)}
                  aria-label="Close members"
                >
                  <X size={16} />
                </button>
              </div>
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
          </>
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
