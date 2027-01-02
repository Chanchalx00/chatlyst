import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';

export default function BrandLogo({ size = 40, showWordmark = false, subtitle = '' }) {
  const { theme } = useTheme();

  return (
    <View style={styles.row}>
      <Svg width={size} height={size} viewBox="0 0 128 128" fill="none">
        <Defs>
          <LinearGradient id="bgGrad" x1="0" y1="0" x2="128" y2="128">
            <Stop offset="0" stopColor="#19150d" />
            <Stop offset="1" stopColor="#060607" />
          </LinearGradient>
          <LinearGradient id="goldGrad" x1="16" y1="16" x2="112" y2="112">
            <Stop offset="0" stopColor="#fff0bc" />
            <Stop offset="0.5" stopColor="#e0b84b" />
            <Stop offset="1" stopColor="#a87918" />
          </LinearGradient>
        </Defs>
        <Rect x="4" y="4" width="120" height="120" rx="30" fill="url(#bgGrad)" />
        <Rect x="5" y="5" width="118" height="118" rx="29" stroke="url(#goldGrad)" strokeWidth="3" />
        <Path
          d="M84.5 41.5A32 32 0 1 0 85 83.2L101 92L96.2 74.5"
          stroke="url(#goldGrad)"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M67 43L71.2 54.8L83 59L71.2 63.2L67 75L62.8 63.2L51 59L62.8 54.8L67 43Z"
          fill="#fff6d6"
        />
      </Svg>
      {showWordmark && (
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: theme.goldBright }]}>Chatlyst</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  textWrap: { justifyContent: 'center' },
  title: { fontSize: 19, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 11, fontWeight: '500', marginTop: -1 },
});
