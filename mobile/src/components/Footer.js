import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export default function Footer() {
  const { theme } = useTheme();
  return (
    <View style={[styles.wrap, { borderTopColor: theme.borderSubtle }]}>
      <Text style={[styles.text, { color: theme.muted }]}>Made with </Text>
      <Ionicons name="heart" size={12} color={theme.heart} />
      <Text style={[styles.text, { color: theme.muted }]}> by </Text>
      <Text style={[styles.author, { color: theme.goldBright }]}>Chanchal Chourasiya</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  text: { fontSize: 12 },
  author: { fontSize: 12, fontWeight: '700' },
});
