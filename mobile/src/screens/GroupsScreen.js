import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import api, { getErrorMessage } from '../lib/api';
import { cachedGet, getCached, invalidateCache, setCached } from '../lib/cache';
import { getInitials } from '../lib/time';
import ThemeToggle from '../components/ThemeToggle';

export default function GroupsScreen({ navigation }) {
  const { user, mergePresence } = useAuth();
  const { theme } = useTheme();

  const [groups, setGroups] = useState(() => getCached('/api/groups')?.data ?? []);
  const [users, setUsers] = useState(() => getCached('/api/users')?.data ?? []);
  const [loading, setLoading] = useState(() => !getCached('/api/groups'));
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(
    async (force = false) => {
      if (force) setRefreshing(true);
      try {
        const [groupsData, usersData] = await Promise.all([
          cachedGet('/api/groups', { ttlMs: 25000, force }),
          cachedGet('/api/users', { ttlMs: 25000, force }),
        ]);
        setGroups(groupsData);
        setUsers(usersData);
        usersData.forEach((u) => mergePresence(u));
      } catch (err) {
        Alert.alert('Error', getErrorMessage(err, 'Could not load groups.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [mergePresence]
  );

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      loadData(false);
    });
    loadData(false);
    return unsub;
  }, [navigation, loadData]);

  const toggleMember = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreate = async () => {
    if (name.trim().length < 2) {
      Alert.alert('Validation', 'Group name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      const { data } = await api.post('/api/groups', {
        name: name.trim(),
        description: description.trim(),
        memberIds: selectedIds,
      });
      setGroups((prev) => {
        const next = [data, ...prev];
        setCached('/api/groups', next, 25000);
        return next;
      });
      invalidateCache('/api/dashboard/stats');
      setModalOpen(false);
      setName('');
      setDescription('');
      setSelectedIds([]);
      navigation.navigate('Chat', { groupId: data.id, groupName: data.name });
    } catch (err) {
      Alert.alert('Error', getErrorMessage(err, 'Failed to create group.'));
    } finally {
      setCreating(false);
    }
  };

  const candidates = users.filter((u) => u.id !== user?.id);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: theme.borderSubtle }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Groups</Text>
        <View style={styles.headerActions}>
          <ThemeToggle />
          <TouchableOpacity
            onPress={() => setModalOpen(true)}
            style={[styles.newBtn, { backgroundColor: theme.gold }]}
          >
            <Ionicons name="add" size={20} color={theme.goldTextDark} />
          </TouchableOpacity>
        </View>
      </View>

      {loading && groups.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.gold} />
          <Text style={[styles.muted, { color: theme.muted }]}>Loading your groups...</Text>
        </View>
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={groups.length === 0 ? styles.emptyContainer : styles.listPad}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadData(true)}
              tintColor={theme.gold}
              colors={[theme.gold]}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="chatbubbles-outline" size={44} color={theme.muted} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No groups yet</Text>
              <Text style={[styles.muted, { color: theme.muted }]}>
                Tap + to create your first real-time group chat.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.groupCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              onPress={() =>
                navigation.navigate('Chat', { groupId: item.id, groupName: item.name })
              }
            >
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: theme.badgeBg, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.avatarText, { color: theme.goldBright }]}>
                  {getInitials(item.name)}
                </Text>
              </View>
              <View style={styles.meta}>
                <View style={styles.topLine}>
                  <Text style={[styles.groupName, { color: theme.text }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.countBadge, { color: theme.muted }]}>
                    {item.memberCount} members
                  </Text>
                </View>
                <Text style={[styles.preview, { color: theme.muted }]} numberOfLines={1}>
                  {item.lastMessage
                    ? item.lastMessage.content || `📎 ${item.lastMessage.mediaName || item.lastMessage.type}`
                    : item.description || 'No messages yet'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.muted} />
            </TouchableOpacity>
          )}
        />
      )}

      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Create Group</Text>
              <TouchableOpacity onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.muted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.label, { color: theme.textSecondary }]}>Group Name</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              placeholder="e.g. Engineering Team"
              placeholderTextColor={theme.muted}
              value={name}
              onChangeText={setName}
            />

            <Text style={[styles.label, { color: theme.textSecondary }]}>Description (optional)</Text>
            <TextInput
              style={[styles.input, styles.textArea, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              placeholder="What is this group about?"
              placeholderTextColor={theme.muted}
              value={description}
              onChangeText={setDescription}
              multiline
            />

            <Text style={[styles.label, { color: theme.textSecondary }]}>
              Add Members ({selectedIds.length} selected)
            </Text>
            <ScrollView style={[styles.pickerBox, { borderColor: theme.border, backgroundColor: theme.inputBg }]}>
              {candidates.length === 0 ? (
                <Text style={[styles.muted, { color: theme.muted, padding: 10 }]}>
                  No other users found yet.
                </Text>
              ) : (
                candidates.map((u) => {
                  const checked = selectedIds.includes(u.id);
                  return (
                    <TouchableOpacity
                      key={u.id}
                      style={[styles.checkRow, { borderBottomColor: theme.borderSubtle }]}
                      onPress={() => toggleMember(u.id)}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={checked ? theme.gold : theme.muted}
                      />
                      <View style={styles.checkMeta}>
                        <Text style={[styles.checkName, { color: theme.text }]}>{u.name}</Text>
                        <Text style={[styles.checkEmail, { color: theme.muted }]}>{u.email}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
                onPress={() => setModalOpen(false)}
              >
                <Text style={{ color: theme.text, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: theme.gold, borderColor: theme.gold }]}
                onPress={handleCreate}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator color={theme.goldTextDark} size="small" />
                ) : (
                  <Text style={{ color: theme.goldTextDark, fontWeight: '700' }}>Create</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  newBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listPad: { padding: 14, gap: 10 },
  emptyContainer: { flex: 1, justifyContent: 'center', padding: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: '700' },
  muted: { fontSize: 13, textAlign: 'center' },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 16,
    borderWidth: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 14, fontWeight: '800' },
  meta: { flex: 1, gap: 2 },
  topLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  groupName: { fontSize: 15, fontWeight: '700', flex: 1 },
  countBadge: { fontSize: 11, fontWeight: '600' },
  preview: { fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '600', marginTop: 10, marginBottom: 6 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 13, height: 44, fontSize: 14 },
  textArea: { height: 70, paddingTop: 10, textAlignVertical: 'top' },
  pickerBox: { maxHeight: 190, borderRadius: 12, borderWidth: 1 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  checkMeta: { flex: 1 },
  checkName: { fontSize: 14, fontWeight: '600' },
  checkEmail: { fontSize: 12 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  modalBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 22,
  },
});
