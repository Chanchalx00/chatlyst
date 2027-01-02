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

export default function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    if (name.trim().length < 2) return setError('Name must be at least 2 characters.');
    if (!email.trim()) return setError('Email is required.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');

    setError('');
    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password);
    } catch (err) {
      setError(getErrorMessage(err, 'Registration failed.'));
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

          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.cardHead}>
              <BrandLogo size={54} />
              <Text style={[styles.heading, { color: theme.text }]}>Create your account</Text>
              <Text style={[styles.sub, { color: theme.muted }]}>
                Join Chatlyst — new accounts start with USER role
              </Text>
            </View>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: theme.dangerBg, borderColor: theme.danger }]}>
                <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
              </View>
            ) : null}

            <Text style={[styles.label, { color: theme.textSecondary }]}>Full Name</Text>
            <View style={[styles.inputWrap, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
              <Ionicons name="person-outline" size={17} color={theme.muted} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Jane Doe"
                placeholderTextColor={theme.muted}
                value={name}
                onChangeText={setName}
              />
            </View>

            <Text style={[styles.label, { color: theme.textSecondary }]}>Email</Text>
            <View style={[styles.inputWrap, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
              <Ionicons name="mail-outline" size={17} color={theme.muted} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="jane@example.com"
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
                placeholder="Min 6 characters"
                placeholderTextColor={theme.muted}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
            </View>

            <TouchableOpacity
              onPress={handleRegister}
              disabled={submitting}
              activeOpacity={0.85}
              style={[styles.primaryBtn, { backgroundColor: theme.gold, opacity: submitting ? 0.65 : 1 }]}
            >
              {submitting ? (
                <ActivityIndicator color={theme.goldTextDark} />
              ) : (
                <Text style={[styles.primaryBtnText, { color: theme.goldTextDark }]}>
                  Create Account
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.linkRow}>
              <Text style={[styles.linkMuted, { color: theme.muted }]}>
                Already have an account?{' '}
                <Text style={{ color: theme.goldBright, fontWeight: '700' }}>Sign in</Text>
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
    marginTop: 22,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '700' },
  linkRow: { marginTop: 18, alignItems: 'center' },
  linkMuted: { fontSize: 13 },
});
