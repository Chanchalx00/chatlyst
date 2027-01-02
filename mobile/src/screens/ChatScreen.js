import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { resolveMediaUrl } from '../config/env';
import api, { getErrorMessage } from '../lib/api';
import { cachedGet, getCached, invalidateCache, setCached } from '../lib/cache';
import { getStompClient } from '../lib/socket';
import { formatFileSize, formatMessageTime, getInitials } from '../lib/time';
import PresenceBadge from '../components/PresenceBadge';

const MessageItem = memo(function MessageItem({ message, isMine, theme }) {
  const mediaHref = resolveMediaUrl(message.mediaUrl);

  return (
    <View style={[styles.msgRow, isMine ? styles.msgRowMine : styles.msgRowOther]}>
      {!isMine && (
        <View style={[styles.msgAvatar, { backgroundColor: theme.gold }]}>
          <Text style={[styles.msgAvatarText, { color: theme.goldTextDark }]}>
            {getInitials(message.sender?.name)}
          </Text>
        </View>
      )}
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isMine ? theme.bubbleMine : theme.bubbleOther,
            borderColor: isMine ? theme.gold : theme.borderSubtle,
          },
          isMine ? styles.bubbleMineRadius : styles.bubbleOtherRadius,
        ]}
      >
        <View style={styles.msgMeta}>
          <Text style={[styles.msgSender, { color: isMine ? theme.goldBright : theme.textSecondary }]}>
            {isMine ? 'You' : message.sender?.name}
          </Text>
          <Text style={[styles.msgTime, { color: theme.muted }]}>
            {formatMessageTime(message.createdAt)}
          </Text>
        </View>

        {message.mediaUrl && message.type === 'IMAGE' ? (
          <TouchableOpacity onPress={() => Linking.openURL(mediaHref)}>
            <Image source={{ uri: mediaHref }} style={styles.msgImage} resizeMode="cover" />
          </TouchableOpacity>
        ) : message.mediaUrl ? (
          <TouchableOpacity
            onPress={() => Linking.openURL(mediaHref)}
            style={[styles.fileCard, { borderColor: theme.border, backgroundColor: theme.surfaceAlt }]}
          >
            <Ionicons
              name={
                message.type === 'VIDEO'
                  ? 'videocam-outline'
                  : message.type === 'AUDIO'
                    ? 'musical-notes-outline'
                    : 'document-text-outline'
              }
              size={22}
              color={theme.goldBright}
            />
            <View style={styles.fileInfo}>
              <Text style={[styles.fileName, { color: theme.text }]} numberOfLines={1}>
                {message.mediaName || 'Shared file'}
              </Text>
              <Text style={[styles.fileSize, { color: theme.muted }]}>
                {formatFileSize(message.mediaSize)} · Tap to open
              </Text>
            </View>
            <Ionicons name="open-outline" size={16} color={theme.muted} />
          </TouchableOpacity>
        ) : null}

        {message.content ? (
          <Text style={[styles.msgText, { color: theme.text }]}>{message.content}</Text>
        ) : null}
      </View>
    </View>
  );
});

export default function ChatScreen({ route, navigation }) {
  const { groupId, groupName } = route.params;
  const { user, socketConnected, presenceMap, mergePresence, nowMs } = useAuth();
  const { theme } = useTheme();

  const [group, setGroup] = useState(null);
  const [allUsers, setAllUsers] = useState(() => getCached('/api/users')?.data ?? []);
  const [messages, setMessages] = useState(() => getCached(`/api/groups/${groupId}/messages`)?.data ?? []);
  const [loading, setLoading] = useState(() => !getCached(`/api/groups/${groupId}/messages`));
  const [text, setText] = useState('');
  const [pendingFile, setPendingFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});

  const listRef = useRef(null);
  const typingStopTimerRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const expiryTimersRef = useRef({});

  const emitTyping = useCallback(
    (isTyping) => {
      const client = getStompClient();
      if (!client?.connected) return;
      try {
        client.publish({
          destination: `/app/chat/${groupId}/typing`,
          body: JSON.stringify({ typing: isTyping }),
        });
      } catch {
        // ignore transient errors
      }
    },
    [groupId]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      cachedGet(`/api/groups/${groupId}/messages`, { ttlMs: 15000 }),
      api.get(`/api/groups/${groupId}`).then((r) => r.data),
      cachedGet('/api/users', { ttlMs: 25000 }),
    ])
      .then(([msgsData, groupData, usersData]) => {
        if (cancelled) return;
        setMessages(msgsData);
        setGroup(groupData);
        setAllUsers(usersData);
        usersData.forEach((u) => mergePresence(u));
      })
      .catch((err) => {
        if (!cancelled) Alert.alert('Error', getErrorMessage(err, 'Could not load chat.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [groupId, mergePresence]);

  useEffect(() => {
    const client = getStompClient();
    if (!socketConnected || !client?.connected) return;

    const msgSub = client.subscribe(`/topic/groups/${groupId}`, (frame) => {
      try {
        const incoming = JSON.parse(frame.body);
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          const next = [...prev, incoming];
          setCached(`/api/groups/${groupId}/messages`, next, 15000);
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
        // ignore malformed
      }
    });

    const typingSub = client.subscribe(`/topic/groups/${groupId}/typing`, (frame) => {
      try {
        const evt = JSON.parse(frame.body);
        if (!evt?.userId || evt.userId === user?.id) return;
        if (expiryTimersRef.current[evt.userId]) {
          clearTimeout(expiryTimersRef.current[evt.userId]);
          delete expiryTimersRef.current[evt.userId];
        }
        if (evt.typing) {
          setTypingUsers((prev) => ({ ...prev, [evt.userId]: evt.name || 'Someone' }));
          expiryTimersRef.current[evt.userId] = setTimeout(() => {
            setTypingUsers((prev) => {
              const next = { ...prev };
              delete next[evt.userId];
              return next;
            });
            delete expiryTimersRef.current[evt.userId];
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
        // ignore malformed
      }
    });

    const timers = expiryTimersRef.current;
    return () => {
      msgSub.unsubscribe();
      typingSub.unsubscribe();
      emitTyping(false);
      Object.values(timers).forEach((t) => clearTimeout(t));
      Object.keys(timers).forEach((k) => delete timers[k]);
    };
  }, [groupId, socketConnected, user?.id, emitTyping]);

  useEffect(() => {
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
  }, [groupId]);

  const handleTextChange = (val) => {
    setText(val);
    const now = Date.now();
    if (val.trim()) {
      if (now - lastTypingSentRef.current > 1500) {
        emitTyping(true);
        lastTypingSentRef.current = now;
      }
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = setTimeout(() => {
        emitTyping(false);
        lastTypingSentRef.current = 0;
      }, 2000);
    } else {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      emitTyping(false);
      lastTypingSentRef.current = 0;
    }
  };

  const pickMedia = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: 0.8,
    });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    setPendingFile({
      uri: asset.uri,
      name: asset.fileName || `media-${Date.now()}.${asset.type === 'video' ? 'mp4' : 'jpg'}`,
      mimeType: asset.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
    });
  };

  const pickDocument = async () => {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    setPendingFile({
      uri: asset.uri,
      name: asset.name || 'document',
      mimeType: asset.mimeType || 'application/octet-stream',
    });
  };

  const handleAttach = () => {
    Alert.alert('Share Media or File', 'Choose what you want to attach', [
      { text: 'Photo / Video', onPress: pickMedia },
      { text: 'Document / File', onPress: pickDocument },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSend = async () => {
    if (sending) return;
    const trimmed = text.trim();
    if (!trimmed && !pendingFile) return;

    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    emitTyping(false);
    lastTypingSentRef.current = 0;

    setSending(true);
    try {
      let payload = { content: trimmed, type: 'TEXT' };
      if (pendingFile) {
        const formData = new FormData();
        formData.append('file', {
          uri: pendingFile.uri,
          name: pendingFile.name,
          type: pendingFile.mimeType,
        });
        const { data: uploaded } = await api.post('/api/files/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        payload = {
          content: trimmed,
          type: uploaded.messageType,
          mediaUrl: uploaded.url,
          mediaName: uploaded.fileName,
          mediaContentType: uploaded.contentType,
          mediaSize: uploaded.size,
        };
      }

      const { data: saved } = await api.post(`/api/groups/${groupId}/messages`, payload);
      setMessages((prev) => {
        if (prev.some((m) => m.id === saved.id)) return prev;
        const next = [...prev, saved];
        setCached(`/api/groups/${groupId}/messages`, next, 15000);
        return next;
      });
      invalidateCache('/api/groups');
      invalidateCache('/api/dashboard/stats');
      setText('');
      setPendingFile(null);
    } catch (err) {
      Alert.alert('Send Failed', getErrorMessage(err, 'Could not send message.'));
    } finally {
      setSending(false);
    }
  };

  const typingLabel = useMemo(() => {
    const names = Object.values(typingUsers);
    if (!names.length) return '';
    if (names.length === 1) return `${names[0]} is typing…`;
    if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
    return `${names.length} people are typing…`;
  }, [typingUsers]);

  const canManage = useMemo(() => {
    if (!group || !user) return false;
    if (user.role === 'ADMIN') return true;
    if (group.createdBy?.id === user.id) return true;
    return Boolean(group.members?.some((m) => m.user.id === user.id && m.groupAdmin));
  }, [group, user]);

  const nonMembers = useMemo(() => {
    if (!group) return [];
    const ids = new Set((group.members || []).map((m) => m.user.id));
    return allUsers.filter((u) => !ids.has(u.id));
  }, [group, allUsers]);

  const handleAddMember = async (memberId) => {
    try {
      const { data } = await api.post(`/api/groups/${groupId}/members`, { userId: memberId });
      setGroup(data);
      invalidateCache('/api/groups');
    } catch (err) {
      Alert.alert('Error', getErrorMessage(err, 'Could not add member.'));
    }
  };

  const handleRemoveMember = async (memberId) => {
    try {
      const { data } = await api.delete(`/api/groups/${groupId}/members/${memberId}`);
      setGroup(data);
      invalidateCache('/api/groups');
    } catch (err) {
      Alert.alert('Error', getErrorMessage(err, 'Could not remove member.'));
    }
  };

  const handleDeleteGroup = () => {
    Alert.alert('Delete Group', `Delete "${group?.name || groupName}" and all messages?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/api/groups/${groupId}`);
            invalidateCache('/api/groups');
            invalidateCache(`/api/groups/${groupId}/messages`);
            invalidateCache('/api/dashboard/stats');
            setMembersOpen(false);
            navigation.goBack();
          } catch (err) {
            Alert.alert('Error', getErrorMessage(err, 'Could not delete group.'));
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <View style={styles.headerMeta}>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
            {group?.name || groupName}
          </Text>
          <Text style={[styles.headerSub, { color: typingLabel ? theme.goldBright : theme.muted }]} numberOfLines={1}>
            {typingLabel || `${group?.memberCount ?? ''} members`}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => setMembersOpen(true)}
          style={[styles.headerIcon, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
        >
          <Ionicons name="people-outline" size={18} color={theme.text} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {loading && messages.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={theme.gold} />
            <Text style={[styles.muted, { color: theme.muted }]}>Loading messages...</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={messages.length === 0 ? styles.emptyContainer : styles.msgList}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            ListEmptyComponent={
              <Text style={[styles.muted, { color: theme.muted }]}>
                No messages yet. Say hello or share a file!
              </Text>
            }
            renderItem={({ item }) => (
              <MessageItem message={item} isMine={item.sender?.id === user?.id} theme={theme} />
            )}
          />
        )}

        {typingLabel ? (
          <View style={[styles.typingBar, { backgroundColor: theme.surfaceAlt }]}>
            <Text style={[styles.typingText, { color: theme.goldBright }]}>{typingLabel}</Text>
          </View>
        ) : null}

        {pendingFile ? (
          <View style={[styles.pendingBar, { backgroundColor: theme.badgeBg, borderTopColor: theme.border }]}>
            <Ionicons name="attach" size={16} color={theme.goldBright} />
            <Text style={[styles.pendingName, { color: theme.text }]} numberOfLines={1}>
              {pendingFile.name}
            </Text>
            <TouchableOpacity onPress={() => setPendingFile(null)}>
              <Ionicons name="close-circle" size={18} color={theme.muted} />
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          <TouchableOpacity
            onPress={handleAttach}
            style={[styles.attachBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
          >
            <Ionicons name="attach" size={20} color={theme.text} />
          </TouchableOpacity>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text },
            ]}
            placeholder={pendingFile ? 'Add a caption...' : 'Message...'}
            placeholderTextColor={theme.muted}
            value={text}
            onChangeText={handleTextChange}
            multiline
            maxLength={4000}
          />
          <TouchableOpacity
            onPress={handleSend}
            disabled={sending || (!text.trim() && !pendingFile)}
            style={[
              styles.sendBtn,
              {
                backgroundColor: theme.gold,
                opacity: sending || (!text.trim() && !pendingFile) ? 0.5 : 1,
              },
            ]}
          >
            {sending ? (
              <ActivityIndicator color={theme.goldTextDark} size="small" />
            ) : (
              <Ionicons name="send" size={17} color={theme.goldTextDark} />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={membersOpen} animationType="slide" transparent onRequestClose={() => setMembersOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                Members ({group?.memberCount ?? 0})
              </Text>
              <TouchableOpacity onPress={() => setMembersOpen(false)}>
                <Ionicons name="close" size={22} color={theme.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.membersScroll}>
              {(group?.members || []).map((m) => {
                const live = { ...m.user, ...(presenceMap[m.user.id] || {}) };
                const isYou = live.id === user?.id;
                return (
                  <View key={live.id} style={[styles.memberRow, { borderBottomColor: theme.borderSubtle }]}>
                    <View style={styles.memberMeta}>
                      <Text style={[styles.memberName, { color: theme.text }]}>
                        {live.name}
                        {isYou ? <Text style={{ color: theme.goldBright }}> (You)</Text> : null}
                        {m.groupAdmin ? <Text style={{ color: theme.gold }}> · HOST</Text> : null}
                      </Text>
                      <PresenceBadge user={live} nowMs={nowMs} isYou={isYou} />
                    </View>
                    {canManage && !isYou && (
                      <TouchableOpacity onPress={() => handleRemoveMember(live.id)}>
                        <Ionicons name="remove-circle-outline" size={22} color={theme.danger} />
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}

              {canManage && nonMembers.length > 0 && (
                <>
                  <Text style={[styles.addHeader, { color: theme.goldBright }]}>Add Members</Text>
                  {nonMembers.map((u) => (
                    <TouchableOpacity
                      key={u.id}
                      style={[styles.memberRow, { borderBottomColor: theme.borderSubtle }]}
                      onPress={() => handleAddMember(u.id)}
                    >
                      <View style={styles.memberMeta}>
                        <Text style={[styles.memberName, { color: theme.text }]}>{u.name}</Text>
                        <Text style={[styles.muted, { color: theme.muted, textAlign: 'left' }]}>{u.email}</Text>
                      </View>
                      <Ionicons name="add-circle-outline" size={22} color={theme.gold} />
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </ScrollView>
            {canManage && (
              <TouchableOpacity
                onPress={handleDeleteGroup}
                style={[styles.deleteBtn, { backgroundColor: theme.dangerBg, borderColor: theme.danger }]}
              >
                <Ionicons name="trash-outline" size={16} color={theme.danger} />
                <Text style={{ color: theme.danger, fontWeight: '700' }}>Delete Group</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 4 },
  headerMeta: { flex: 1 },
  headerTitle: { fontSize: 16, fontWeight: '800' },
  headerSub: { fontSize: 12 },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { fontSize: 13, textAlign: 'center' },
  msgList: { padding: 14, gap: 10 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '85%' },
  msgRowMine: { alignSelf: 'flex-end' },
  msgRowOther: { alignSelf: 'flex-start' },
  msgAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgAvatarText: { fontSize: 10, fontWeight: '800' },
  bubble: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 5 },
  bubbleMineRadius: { borderRadius: 16, borderBottomRightRadius: 4 },
  bubbleOtherRadius: { borderRadius: 16, borderBottomLeftRadius: 4 },
  msgMeta: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  msgSender: { fontSize: 11, fontWeight: '700' },
  msgTime: { fontSize: 10 },
  msgText: { fontSize: 14.5, lineHeight: 20 },
  msgImage: { width: 220, height: 170, borderRadius: 10, marginTop: 2 },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 190,
  },
  fileInfo: { flex: 1 },
  fileName: { fontSize: 13, fontWeight: '600' },
  fileSize: { fontSize: 11 },
  typingBar: { paddingHorizontal: 16, paddingVertical: 5 },
  typingText: { fontSize: 12, fontStyle: 'italic' },
  pendingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pendingName: { flex: 1, fontSize: 13, fontWeight: '600' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  attachBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 9,
    fontSize: 15,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, maxHeight: '78%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  membersScroll: { maxHeight: 360 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  memberMeta: { flex: 1, gap: 2 },
  memberName: { fontSize: 14, fontWeight: '700' },
  addHeader: { fontSize: 12, fontWeight: '700', marginTop: 16, marginBottom: 4, textTransform: 'uppercase' },
  deleteBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
});
