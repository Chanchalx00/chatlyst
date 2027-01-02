import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import api, { getErrorMessage } from '../lib/api';
import { cachedGet, getCached, invalidateCache } from '../lib/cache';
import PresenceBadge from '../components/PresenceBadge';
import ThemeToggle from '../components/ThemeToggle';
import Footer from '../components/Footer';

export default function AdminScreen() {
  const { user: currentUser, presenceMap, mergePresence, nowMs } = useAuth();
  const { theme } = useTheme();

  const [users, setUsers] = useState(() => getCached('/api/admin/users')?.data ?? []);
  const [groups, setGroups] = useState(() => getCached('/api/admin/groups')?.data ?? []);
  const [loading, setLoading] = useState(() => !getCached('/api/admin/users'));
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(
    async (force = false) => {
      if (force) setRefreshing(true);
      try {
        const [usersData, groupsData] = await Promise.all([
          cachedGet('/api/admin/users', { ttlMs: 20000, force }),
          cachedGet('/api/admin/groups', { ttlMs: 20000, force }),
        ]);
        setUsers(usersData);
        setGroups(groupsData);
        usersData.forEach((u) => mergePresence(u));
      } catch (err) {
        Alert.alert('Error', getErrorMessage(err, 'Could not load admin data.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [mergePresence]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const toggleRole = async (target) => {
    const nextRole = target.role === 'ADMIN' ? 'USER' : 'ADMIN';
    try {
      const { data } = await api.patch(`/api/admin/users/${target.id}/role`, { role: nextRole });
      setUsers((prev) => prev.map((u) => (u.id === data.id ? data : u)));
      invalidateCache('/api/admin/users');
      invalidateCache('/api/users');
      mergePresence(data);
    } catch (err) {
      Alert.alert('Error', getErrorMessage(err, 'Failed to update role.'));
    }
  };

  const deleteUser = (target) => {
    Alert.alert('Delete User', `Delete ${target.name} (${target.email})?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/api/admin/users/${target.id}`);
            invalidateCache('/api/admin/users');
            invalidateCache('/api/users');
            invalidateCache('/api/dashboard/stats');
            setUsers((prev) => prev.filter((u) => u.id !== target.id));
          } catch (err) {
            Alert.alert('Error', getErrorMessage(err, 'Failed to delete user.'));
          }
        },
      },
    ]);
  };

  const deleteGroup = (group) => {
    Alert.alert('Delete Group', `Delete "${group.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/api/admin/groups/${group.id}`);
            invalidateCache('/api/admin/groups');
            invalidateCache('/api/groups');
            invalidateCache('/api/dashboard/stats');
            setGroups((prev) => prev.filter((g) => g.id !== group.id));
          } catch (err) {
            Alert.alert('Error', getErrorMessage(err, 'Failed to delete group.'));
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: theme.borderSubtle }]}>
        <Text style={[styles.headerTitle, { color: theme.goldBright }]}>Admin Panel</Text>
        <ThemeToggle />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor={theme.gold}
            colors={[theme.gold]}
          />
        }
      >
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Users ({users.length})</Text>
          {loading && users.length === 0 ? (
            <ActivityIndicator color={theme.gold} style={styles.loader} />
          ) : (
            users.map((u) => {
              const live = { ...u, ...(presenceMap[u.id] || {}) };
              const isSelf = live.id === currentUser?.id;
              return (
                <View key={live.id} style={[styles.row, { borderBottomColor: theme.borderSubtle }]}>
                  <View style={styles.rowMeta}>
                    <Text style={[styles.rowName, { color: theme.text }]}>
                      {live.name}
                      {isSelf ? <Text style={{ color: theme.goldBright }}> (You)</Text> : null}
                    </Text>
                    <Text style={[styles.email, { color: theme.muted }]} numberOfLines={1}>
                      {live.email}
                    </Text>
                    <PresenceBadge user={live} nowMs={nowMs} isYou={isSelf} />
                  </View>
                  <View style={styles.actions}>
                    <TouchableOpacity
                      disabled={isSelf}
                      onPress={() => toggleRole(live)}
                      style={[
                        styles.roleBtn,
                        {
                          backgroundColor: live.role === 'ADMIN' ? theme.badgeBg : theme.surfaceAlt,
                          borderColor: theme.border,
                          opacity: isSelf ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Text style={{ color: theme.goldBright, fontSize: 11, fontWeight: '700' }}>
                        {live.role}
                      </Text>
                    </TouchableOpacity>
                    {!isSelf && (
                      <TouchableOpacity onPress={() => deleteUser(live)}>
                        <Ionicons name="trash-outline" size={20} color={theme.danger} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>All Groups ({groups.length})</Text>
          {groups.map((g) => (
            <View key={g.id} style={[styles.row, { borderBottomColor: theme.borderSubtle }]}>
              <View style={styles.rowMeta}>
                <Text style={[styles.rowName, { color: theme.text }]}>{g.name}</Text>
                <Text style={[styles.email, { color: theme.muted }]}>
                  {g.memberCount} members · {g.messageCount} msgs
                </Text>
              </View>
              <TouchableOpacity onPress={() => deleteGroup(g)}>
                <Ionicons name="trash-outline" size={20} color={theme.danger} />
              </TouchableOpacity>
            </View>
          ))}
        </View>

        <Footer />
      </ScrollView>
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
  headerTitle: { fontSize: 22, fontWeight: '800' },
  scroll: { padding: 16, gap: 14 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 6 },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  loader: { paddingVertical: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowMeta: { flex: 1, gap: 2 },
  rowName: { fontSize: 14, fontWeight: '700' },
  email: { fontSize: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  roleBtn: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
});
