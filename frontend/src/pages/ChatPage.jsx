import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { cachedGet, getCached, invalidateCache, setCached } from '../lib/cache';
import { useAuth } from '../context/AuthContext';
import { getStompClient } from '../lib/socket';
import { formatMessageTime, getInitials } from '../lib/time';
import CreateGroupModal from '../components/CreateGroupModal';
import MediaPreview from '../components/MediaPreview';
import PresenceBadge from '../components/PresenceBadge';
import Footer from '../components/Footer';
import useDocumentTitle from '../hooks/useDocumentTitle';

// Memoized so typing in the composer never re-renders the entire message history
const MessageBubble = memo(function MessageBubble({ message, isMine }) {
  return (
    <div className={`msg-row ${isMine ? 'mine' : ''}`}>
      {!isMine && (
        <div className="avatar sm">
          {message.sender?.avatarUrl ? (
            <img src={message.sender.avatarUrl} alt={message.sender.name} className="avatar-img" referrerPolicy="no-referrer" />
          ) : (
            getInitials(message.sender?.name)
          )}
        </div>
      )}
      <div className={`msg-bubble ${isMine ? 'mine' : ''}`}>
        <div className="msg-meta">
          <strong>{isMine ? 'You' : message.sender?.name}</strong>
          <span>{formatMessageTime(message.createdAt)}</span>
        </div>
        <MediaPreview message={message} />
        {message.content && <p className="msg-text">{message.content}</p>}
      </div>
    </div>
  );
});

const GroupListItem = memo(function GroupListItem({ group, active, onSelect }) {
  return (
    <button
      type="button"
      className={`group-item ${active ? 'active' : ''}`}
      onClick={() => onSelect(group.id)}
    >
      <div className="group-avatar">{getInitials(group.name)}</div>
      <div className="group-item-meta">
        <div className="group-item-top">
          <strong className="truncate">{group.name}</strong>
          <small>{group.memberCount}</small>
        </div>
        <p className="muted small truncate">
          {group.lastMessage
            ? group.lastMessage.content || `📎 ${group.lastMessage.mediaName || group.lastMessage.type}`
            : group.description || 'No messages yet'}
        </p>
      </div>
    </button>
  );
});

const MemberItem = memo(function MemberItem({ member, liveUser, isYou, canManage, nowMs, onRemove }) {
  return (
    <div className={`member-item ${isYou ? 'is-you' : ''}`}>
      <div className="avatar sm">
        {liveUser.avatarUrl ? (
          <img src={liveUser.avatarUrl} alt={liveUser.name} className="avatar-img" referrerPolicy="no-referrer" />
        ) : (
          getInitials(liveUser.name)
        )}
        <span className={`avatar-dot ${liveUser.online || isYou ? 'online pulse-ring' : 'offline'}`} />
      </div>
      <div className="member-item-meta">
        <div className="presence-row-title">
          <strong className="truncate">
            {liveUser.name}
            {isYou && <span className="you-tag"> (You)</span>}
          </strong>
          {member.groupAdmin && <span className="role-chip admin">HOST</span>}
        </div>
        <PresenceBadge user={liveUser} nowMs={nowMs} isYou={isYou} />
      </div>
      {canManage && !isYou && (
        <button
          type="button"
          className="icon-btn"
          title="Remove member"
          onClick={() => onRemove(member.user.id)}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
});

function GroupSkeletons() {
  return (
    <div className="skeleton-list pad" aria-busy="true" aria-label="Loading groups">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="skeleton-row">
          <div className="skeleton-circle square" />
          <div className="skeleton-lines">
            <div className="skeleton-bar w-65" />
            <div className="skeleton-bar w-45" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ChatPage() {
  useDocumentTitle('Group Chat', 'Chatlyst real-time group messaging with instant media file sharing and live presence.');
  const { user, socketConnected, presenceMap, mergePresence, nowMs } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Instant hydration from in-memory SWR cache
  const [groups, setGroups] = useState(() => getCached('/api/groups')?.data ?? []);
  const [users, setUsers] = useState(() => getCached('/api/users')?.data ?? []);
  const [groupsLoading, setGroupsLoading] = useState(() => !getCached('/api/groups'));
  const [activeGroupId, setActiveGroupId] = useState(() => {
    const id = Number(searchParams.get('group'));
    if (Number.isFinite(id) && id > 0) return id;
    const cachedGroups = getCached('/api/groups')?.data;
    return cachedGroups?.[0]?.id ?? null;
  });
  const [mobileShowChat, setMobileShowChat] = useState(() => Boolean(Number(searchParams.get('group'))));
  const [messages, setMessages] = useState(() => {
    const id = Number(searchParams.get('group')) || getCached('/api/groups')?.data?.[0]?.id;
    return id ? (getCached(`/api/groups/${id}/messages`)?.data ?? []) : [];
  });
  const [messagesLoading, setMessagesLoading] = useState(false);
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
    try {
      const [groupsData, usersData] = await Promise.all([
        cachedGet('/api/groups', { ttlMs: 25000 }),
        cachedGet('/api/users', { ttlMs: 25000 }),
      ]);
      setGroups(groupsData);
      setUsers(usersData);
      usersData.forEach((u) => mergePresence(u));
      setActiveGroupId((prev) => {
        if (prev && groupsData.some((g) => g.id === prev)) return prev;
        return groupsData[0]?.id ?? null;
      });
    } finally {
      setGroupsLoading(false);
    }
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
      setMessagesLoading(false);
      return;
    }

    setSearchParams({ group: String(activeGroupId) }, { replace: true });
    setTypingUsers({});

    const msgKey = `/api/groups/${activeGroupId}/messages`;
    const cached = getCached(msgKey);
    if (cached) {
      setMessages(cached.data);
      setMessagesLoading(false);
    } else {
      setMessages([]);
      setMessagesLoading(true);
    }

    let cancelled = false;
    cachedGet(msgKey, { ttlMs: 15000 })
      .then((data) => {
        if (!cancelled) setMessages(data);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, 'Failed to load messages.'));
      })
      .finally(() => {
        if (!cancelled) setMessagesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeGroupId, setSearchParams]);

  // Subscribe to real-time messages and typing events
  useEffect(() => {
    const client = getStompClient();
    if (!activeGroupId || !socketConnected || !client?.connected) return;

    const msgSub = client.subscribe(`/topic/groups/${activeGroupId}`, (frame) => {
      try {
        const incoming = JSON.parse(frame.body);
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          const next = [...prev, incoming];
          setCached(`/api/groups/${activeGroupId}/messages`, next, 15000);
          return next;
        });
        setGroups((prev) => {
          const next = prev.map((g) =>
            g.id === incoming.groupId
              ? { ...g, messageCount: g.messageCount + 1, lastMessage: incoming }
              : g
          );
          setCached('/api/groups', next, 25000);
          return next;
        });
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

  const handleSelectGroup = useCallback(
    (id) => {
      if (activeGroupId && activeGroupId !== id) {
        emitTyping(activeGroupId, false);
      }
      setActiveGroupId(id);
      setMobileShowChat(true);
    },
    [activeGroupId, emitTyping]
  );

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
      setMessages((prev) => {
        if (prev.some((m) => m.id === saved.id)) return prev;
        const next = [...prev, saved];
        setCached(`/api/groups/${activeGroupId}/messages`, next, 15000);
        return next;
      });
      invalidateCache('/api/dashboard/stats');
      setText('');
      clearPendingFile();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to send message.'));
    } finally {
      setUploading(false);
      setSending(false);
    }
  };

  const handleGroupCreated = useCallback((group) => {
    setGroups((prev) => {
      const next = [group, ...prev];
      setCached('/api/groups', next, 25000);
      return next;
    });
    invalidateCache('/api/dashboard/stats');
    setActiveGroupId(group.id);
    setMobileShowChat(true);
    setShowCreate(false);
  }, []);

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
      setGroups((prev) => {
        const next = prev.map((g) => (g.id === data.id ? data : g));
        setCached('/api/groups', next, 25000);
        return next;
      });
      setAddMemberId('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to add member.'));
    }
  };

  const handleRemoveMember = useCallback(
    async (memberId) => {
      if (!activeGroupId) return;
      try {
        const { data } = await api.delete(`/api/groups/${activeGroupId}/members/${memberId}`);
        setGroups((prev) => {
          const next = prev.map((g) => (g.id === data.id ? data : g));
          setCached('/api/groups', next, 25000);
          return next;
        });
      } catch (err) {
        setError(getErrorMessage(err, 'Failed to remove member.'));
      }
    },
    [activeGroupId]
  );

  const handleDeleteGroup = async () => {
    if (!activeGroup || !window.confirm(`Delete group "${activeGroup.name}" and all its messages?`)) {
      return;
    }
    try {
      await api.delete(`/api/groups/${activeGroup.id}`);
      invalidateCache(`/api/groups/${activeGroup.id}/messages`);
      invalidateCache('/api/dashboard/stats');
      setGroups((prev) => {
        const remaining = prev.filter((g) => g.id !== activeGroup.id);
        setCached('/api/groups', remaining, 25000);
        setActiveGroupId(remaining[0]?.id ?? null);
        return remaining;
      });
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
          {groupsLoading && groups.length === 0 ? (
            <GroupSkeletons />
          ) : groups.length === 0 ? (
            <p className="muted small pad">No groups yet. Click + to create one.</p>
          ) : (
            groups.map((g) => (
              <GroupListItem
                key={g.id}
                group={g}
                active={g.id === activeGroupId}
                onSelect={handleSelectGroup}
              />
            ))
          )}
        </div>
      </aside>

      <section className="chat-main">
        {groupsLoading && !activeGroup ? (
          <div className="full-center" role="status" aria-live="polite">
            <div className="spinner" />
            <p className="muted small">Loading your groups...</p>
          </div>
        ) : !activeGroup ? (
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
              {messagesLoading && messages.length === 0 ? (
                <div className="full-center" style={{ minHeight: '200px' }}>
                  <div className="spinner" />
                  <p className="muted small">Loading messages...</p>
                </div>
              ) : messages.length === 0 ? (
                <p className="muted small center">No messages yet. Say hello or share a file!</p>
              ) : (
                messages.map((m) => (
                  <MessageBubble
                    key={m.id}
                    message={m}
                    isMine={m.sender?.id === user?.id}
                  />
                ))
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
                    <MemberItem
                      key={m.user.id}
                      member={m}
                      liveUser={liveUser}
                      isYou={m.user.id === user?.id}
                      canManage={canManageGroup}
                      nowMs={nowMs}
                      onRemove={handleRemoveMember}
                    />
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
