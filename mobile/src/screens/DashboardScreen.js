import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { cachedGet, getCached } from '../lib/cache';
import { getInitials } from '../lib/time';
import BrandLogo from '../components/BrandLogo';
import ThemeToggle from '../components/ThemeToggle';
import PresenceBadge from '../components/PresenceBadge';
import Footer from '../components/Footer';

const PresenceRow = memo(function PresenceRow({ member, isYou, nowMs, theme }) {
  return (
    <View
      style={[
        styles.rowCard,
        {
          backgroundColor: isYou ? theme.badgeBg : theme.surfaceAlt,
          borderColor: isYou ? theme.gold : theme.borderSubtle,
        },
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: theme.gold }]}>
        {member.avatarUrl ? (
          <Image source={{ uri: member.avatarUrl }} style={styles.avatarImg} />
        ) : (
          <Text style={[styles.avatarText, { color: theme.goldTextDark }]}>
            {getInitials(member.name)}
          </Text>
        )}
        <View
          style={[
            styles.avatarDot,
            {
              backgroundColor: member.online || isYou ? theme.online : theme.offline,
              borderColor: theme.surface,
            },
          ]}
        />
      </View>
      <View style={styles.rowMeta}>
        <View style={styles.rowTitleLine}>
          <Text style={[styles.rowName, { color: theme.text }]} numberOfLines={1}>
            {member.name}
            {isYou ? <Text style={{ color: theme.goldBright }}> (You)</Text> : null}
          </Text>
          <View
            style={[
              styles.roleChip,
              {
                backgroundColor:
                  member.role === 'ADMIN' ? theme.badgeBg : theme.borderSubtle,
              },
            ]}
          >
            <Text
              style={[
                styles.roleChipText,
                {
                  color: member.role === 'ADMIN' ? theme.goldBright : theme.textSecondary,
                },
              ]}
            >
              {member.role}
            </Text>
          </View>
        </View>
        <PresenceBadge user={member} nowMs={nowMs} isYou={isYou} />
      </View>
    </View>
  );
});

export default function DashboardScreen({ navigation }) {
  const { user, logout, socketConnected, presenceMap, mergePresence, nowMs } = useAuth();
  const { theme } = useTheme();
  const isAdmin = user?.role === 'ADMIN';

  const [stats, setStats] = useState(() => (isAdmin ? getCached('/api/dashboard/stats')?.data ?? null : null));
  const [users, setUsers] = useState(() => getCached('/api/users')?.data ?? []);
  const [groups, setGroups] = useState(() => getCached('/api/groups')?.data ?? []);
  const [usersLoading, setUsersLoading] = useState(() => !getCached('/api/users'));
  const [groupsLoading, setGroupsLoading] = useState(() => !getCached('/api/groups'));
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(
    async (force = false) => {
      if (force) setRefreshing(true);
      try {
        const reqs = [
          cachedGet('/api/users', { ttlMs: 25000, force }),
          cachedGet('/api/groups', { ttlMs: 25000, force }),
        ];
        if (isAdmin) reqs.push(cachedGet('/api/dashboard/stats', { ttlMs: 20000, force }));
        const [usersData, groupsData, statsData] = await Promise.all(reqs);
        setUsers(usersData);
        setGroups(groupsData);
        if (statsData) setStats(statsData);
        usersData.forEach((u) => mergePresence(u));
      } finally {
        setUsersLoading(false);
        setGroupsLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin, mergePresence]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const liveUsers = useMemo(() => {
    return users
      .map((u) => ({ ...u, ...(presenceMap[u.id] || {}) }))
      .sort((a, b) => {
        if (a.id === user?.id) return -1;
        if (b.id === user?.id) return 1;
        return Number(b.online) - Number(a.online) || a.name.localeCompare(b.name);
      });
  }, [users, presenceMap, user?.id]);

  const liveOnlineCount = useMemo(
    () => liveUsers.filter((u) => u.online || u.id === user?.id).length,
    [liveUsers, user?.id]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: theme.borderSubtle }]}>
        <BrandLogo size={32} showWordmark />
        <View style={styles.headerActions}>
          <ThemeToggle />
          <TouchableOpacity
            onPress={logout}
            style={[styles.iconBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
            accessibilityLabel="Sign out"
          >
            <Ionicons name="log-out-outline" size={18} color={theme.text} />
          </TouchableOpacity>
        </View>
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
        <View style={[styles.heroCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.livePill, { backgroundColor: theme.badgeBg, borderColor: theme.border }]}>
            <View
              style={[
                styles.liveDot,
                { backgroundColor: socketConnected ? theme.online : theme.gold },
              ]}
            />
            <Text style={[styles.liveText, { color: theme.goldBright }]}>
              {socketConnected ? 'Realtime connected' : 'Connecting...'}
            </Text>
          </View>
          <Text style={[styles.welcome, { color: theme.text }]}>
            Welcome, <Text style={{ color: theme.goldBright }}>{user?.name}</Text>
          </Text>
          <Text style={[styles.heroSub, { color: theme.muted }]}>
            Role: {user?.role} · {liveOnlineCount} online now
          </Text>
          <TouchableOpacity
            style={[styles.heroBtn, { backgroundColor: theme.gold }]}
            onPress={() => navigation.navigate('GroupsTab')}
          >
            <Ionicons name="chatbubbles" size={16} color={theme.goldTextDark} />
            <Text style={[styles.heroBtnText, { color: theme.goldTextDark }]}>Open Group Chat</Text>
          </TouchableOpacity>
        </View>

        {isAdmin && (
          <View style={styles.statsGrid}>
            {[
              { label: 'Total Users', value: stats?.totalUsers ?? '—', icon: 'people-outline' },
              { label: 'Online Now', value: liveUsers.length ? liveOnlineCount : (stats?.onlineUsers ?? '—'), icon: 'radio-outline' },
              { label: 'Active Groups', value: stats?.totalGroups ?? '—', icon: 'chatbubbles-outline' },
              { label: 'Media Shared', value: stats?.mediaFilesShared ?? '—', icon: 'images-outline' },
            ].map((item) => (
              <View
                key={item.label}
                style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <Ionicons name={item.icon} size={20} color={theme.goldBright} />
                <Text style={[styles.statValue, { color: theme.text }]}>{item.value}</Text>
                <Text style={[styles.statLabel, { color: theme.muted }]}>{item.label}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Team Presence</Text>
            <Text style={[styles.sectionMeta, { color: theme.muted }]}>
              {usersLoading ? '...' : `${liveOnlineCount} online`}
            </Text>
          </View>
          {usersLoading && liveUsers.length === 0 ? (
            <ActivityIndicator color={theme.gold} style={styles.loader} />
          ) : (
            <View style={styles.listGap}>
              {liveUsers.map((u) => (
                <PresenceRow
                  key={u.id}
                  member={u}
                  isYou={u.id === user?.id}
                  nowMs={nowMs}
                  theme={theme}
                />
              ))}
            </View>
          )}
        </View>

        <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Your Chat Groups</Text>
            <TouchableOpacity onPress={() => navigation.navigate('GroupsTab')}>
              <Text style={[styles.sectionLink, { color: theme.goldBright }]}>View all</Text>
            </TouchableOpacity>
          </View>
          {groupsLoading && groups.length === 0 ? (
            <ActivityIndicator color={theme.gold} style={styles.loader} />
          ) : groups.length === 0 ? (
            <Text style={[styles.emptyText, { color: theme.muted }]}>
              No groups yet. Open the Chat tab to create one.
            </Text>
          ) : (
            <View style={styles.listGap}>
              {groups.slice(0, 5).map((g) => (
                <TouchableOpacity
                  key={g.id}
                  style={[styles.groupRow, { backgroundColor: theme.surfaceAlt, borderColor: theme.borderSubtle }]}
                  onPress={() => navigation.navigate('Chat', { groupId: g.id, groupName: g.name })}
                >
                  <View style={styles.groupRowMain}>
                    <Text style={[styles.rowName, { color: theme.text }]} numberOfLines={1}>
                      {g.name}
                    </Text>
                    <Text style={[styles.groupDesc, { color: theme.muted }]} numberOfLines={1}>
                      {g.description || 'Tap to open conversation'}
                    </Text>
                  </View>
                  <Text style={[styles.groupCount, { color: theme.muted }]}>
                    {g.memberCount} members
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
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
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { padding: 16, gap: 14 },
  heroCard: { borderRadius: 22, borderWidth: 1, padding: 20, gap: 8 },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveText: { fontSize: 11, fontWeight: '600' },
  welcome: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  heroSub: { fontSize: 13 },
  heroBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 18,
  },
  heroBtnText: { fontSize: 14, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '48.3%', borderRadius: 18, borderWidth: 1, padding: 14, gap: 4 },
  statValue: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  statLabel: { fontSize: 12, fontWeight: '500' },
  sectionCard: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionMeta: { fontSize: 12 },
  sectionLink: { fontSize: 13, fontWeight: '600' },
  loader: { paddingVertical: 16 },
  listGap: { gap: 8 },
  emptyText: { fontSize: 13, paddingVertical: 6 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  avatarText: { fontSize: 13, fontWeight: '800' },
  avatarDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  rowMeta: { flex: 1, gap: 2 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  roleChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  roleChipText: { fontSize: 10, fontWeight: '700' },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  groupRowMain: { flex: 1 },
  groupDesc: { fontSize: 12, marginTop: 2 },
  groupCount: { fontSize: 11, fontWeight: '600' },
});
