import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
import { getErrorMessage } from '../lib/api';
import BrandLogo from '../components/BrandLogo';
import ThemeToggle from '../components/ThemeToggle';
import Footer from '../components/Footer';

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const { theme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.topRow}>
            <BrandLogo size={36} showWordmark subtitle="Mobile" />
            <ThemeToggle />
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardHead}>
              <BrandLogo size={54} />
              <Text style={[styles.heading, { color: theme.text }]}>Welcome to Chatlyst</Text>
              <Text style={[styles.sub, { color: theme.muted }]}>
                Real-time group chat &amp; role-based workspace
              </Text>
            </View>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: theme.dangerBg, borderColor: theme.danger }]}>
                <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
              </View>
            ) : null}

            <Text style={[styles.label, { color: theme.textSecondary }]}>Email</Text>
            <View style={[styles.inputWrap, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
              <Ionicons name="mail-outline" size={17} color={theme.muted} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="you@example.com"
                placeholderTextColor={theme.muted}
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
            </View>

            <Text style={[styles.label, { color: theme.textSecondary }]}>Password</Text>
            <View style={[styles.inputWrap, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
              <Ionicons name="lock-closed-outline" size={17} color={theme.muted} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="••••••••"
                placeholderTextColor={theme.muted}
                secureTextEntry={!showPass}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity onPress={() => setShowPass((v) => !v)}>
                <Ionicons
                  name={showPass ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={theme.muted}
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={handleLogin}
              disabled={submitting}
              activeOpacity={0.85}
              style={[styles.primaryBtn, { backgroundColor: theme.gold, opacity: submitting ? 0.65 : 1 }]}
            >
              {submitting ? (
                <ActivityIndicator color={theme.goldTextDark} />
              ) : (
                <Text style={[styles.primaryBtnText, { color: theme.goldTextDark }]}>Sign In</Text>
              )}
            </TouchableOpacity>

            <View style={[styles.demoDivider, { borderTopColor: theme.borderSubtle }]}>
              <Text style={[styles.demoLabel, { color: theme.muted }]}>Quick demo accounts:</Text>
              <View style={styles.demoRow}>
                <TouchableOpacity
                  style={[styles.demoBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
                  onPress={() => {
                    setEmail('admin@chatlyst.local');
                    setPassword('admin123');
                  }}
                >
                  <Text style={[styles.demoBtnText, { color: theme.text }]}>Admin Demo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.demoBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
                  onPress={() => {
                    setEmail('user@chatlyst.local');
                    setPassword('user123');
                  }}
                >
                  <Text style={[styles.demoBtnText, { color: theme.text }]}>User Demo</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity onPress={() => navigation.navigate('Register')} style={styles.linkRow}>
              <Text style={[styles.linkMuted, { color: theme.muted }]}>
                Need an account?{' '}
                <Text style={{ color: theme.goldBright, fontWeight: '700' }}>Create one</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
        <Footer />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, padding: 20, justifyContent: 'space-between' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  card: { borderRadius: 24, borderWidth: 1, padding: 22, marginVertical: 'auto' },
  cardHead: { alignItems: 'center', marginBottom: 18, gap: 6 },
  heading: { fontSize: 22, fontWeight: '800', marginTop: 8, letterSpacing: -0.4 },
  sub: { fontSize: 13, textAlign: 'center' },
  errorBox: { borderRadius: 12, borderWidth: 1, padding: 10, marginBottom: 12 },
  errorText: { fontSize: 13, fontWeight: '500' },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 10 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    height: 48,
  },
  input: { flex: 1, fontSize: 15 },
  primaryBtn: {
    borderRadius: 999,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '700' },
  demoDivider: { marginTop: 18, paddingTop: 14, borderTopWidth: 1, alignItems: 'center', gap: 10 },
  demoLabel: { fontSize: 12 },
  demoRow: { flexDirection: 'row', gap: 10 },
  demoBtn: { borderWidth: 1, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 16 },
  demoBtnText: { fontSize: 12, fontWeight: '600' },
  linkRow: { marginTop: 18, alignItems: 'center' },
  linkMuted: { fontSize: 13 },
});
