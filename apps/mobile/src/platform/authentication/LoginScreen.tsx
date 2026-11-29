import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { loginSchema } from '@yasrah/validation';
import { useAppStore } from '../../shared/useAppStore';
import { AppButton, AppInput } from '../../shared/components/ui';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../shared/tokens';

export function LoginScreen() {
  const router = useRouter();
  const login = useAppStore((s) => s.login);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setError(null);
    const parsed = loginSchema.safeParse({ username, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter username and password');
      return;
    }

    setLoading(true);
    try {
      await login(parsed.data.username, parsed.data.password);
      router.replace('/(tabs)/dashboard');
    } catch (err) {
      const axiosErr = err as { response?: { data?: { detail?: string; message?: string } } };
      setError(
        axiosErr.response?.data?.detail ??
          axiosErr.response?.data?.message ??
          (err instanceof Error ? err.message : 'Invalid username or password')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandHeader}>
          <View style={styles.logoCircle}>
            <Ionicons name="layers" size={30} color={Colors.navyAccent} />
          </View>
          <Text style={styles.brand}>YasrahPP</Text>
          <Text style={styles.subtitle}>Enterprise Glass Manufacturing MES</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sign In to Floor Portal</Text>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={Colors.dangerText} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <AppInput
            label="Username"
            required
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            placeholder="e.g. ahmed.khan"
            value={username}
            onChangeText={setUsername}
          />

          <AppInput
            label="Password"
            required
            secureTextEntry
            returnKeyType="done"
            placeholder="Enter password"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => void handleLogin()}
          />

          <AppButton
            title="Sign In"
            variant="primary"
            size="lg"
            loading={loading}
            onPress={() => void handleLogin()}
            style={styles.submitBtn}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.navyBg,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.xl,
  },
  brandHeader: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  logoCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.navyBgHover,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.navyBgActive,
  },
  brand: {
    ...Typography.displayLg,
    color: Colors.navyTextPrimary,
  },
  subtitle: {
    ...Typography.bodySm,
    color: Colors.navyTextSecondary,
  },
  card: {
    backgroundColor: Colors.bgSurface,
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
    ...Shadows.elevated,
  },
  cardTitle: {
    ...Typography.headingLg,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.dangerBorder,
    borderWidth: 1,
    padding: Spacing.md,
    borderRadius: Radii.md,
  },
  errorText: {
    flex: 1,
    ...Typography.bodySm,
    color: Colors.dangerText,
    fontWeight: '600',
  },
  submitBtn: {
    marginTop: Spacing.sm,
  },
});
