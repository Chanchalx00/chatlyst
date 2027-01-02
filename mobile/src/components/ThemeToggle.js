import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export default function ThemeToggle() {
  const { isDark, theme, toggleTheme } = useTheme();
  return (
    <TouchableOpacity
      onPress={toggleTheme}
      activeOpacity={0.75}
      accessibilityLabel={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      style={[
        styles.btn,
        { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
      ]}
    >
      <Ionicons
        name={isDark ? 'sunny' : 'moon'}
        size={18}
        color={theme.goldBright}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
