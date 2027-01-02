import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { formatLastActive } from '../lib/time';

function PresenceBadge({ user, nowMs, isYou = false }) {
  const { theme } = useTheme();
  const isOnline = Boolean(user?.online) || isYou;

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.dot,
          { backgroundColor: isOnline ? theme.online : theme.offline },
        ]}
      />
      <Text
        style={[
          styles.label,
          { color: isOnline ? theme.online : theme.muted },
        ]}
        numberOfLines={1}
      >
        {isOnline ? 'Online' : `Last active ${formatLastActive(user?.lastActiveAt, nowMs)}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { fontSize: 12, fontWeight: '500' },
});

export default memo(PresenceBadge);
