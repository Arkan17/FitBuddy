import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Field,
  Screen,
  SectionHeader,
  space,
  useColors,
} from '@/design';
import {
  friendlyAuthError,
  logInWithEmail,
  sendPasswordReset,
  signUpWithEmail,
  useAuth,
} from '@/services/account';
import {
  appleAvailable,
  continueWithApple,
  continueWithGoogle,
  googleAvailable,
} from '@/services/social-login';
import { useAppStore } from '@/store/app-store';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Firebase refuses shorter passwords. */
const MIN_PASSWORD = 6;

type Mode = 'login' | 'signup';

/**
 * Log in or create an account: Google / Apple, or email and password. Once logged in, the root
 * navigator moves on by itself (to onboarding for a new account, to the app otherwise).
 * A guest who already has a plan opens this from Settings to back it up; it closes on login.
 */
export function AccountScreen() {
  const c = useColors();
  const navigation = useNavigation();
  const loadDemo = useAppStore(s => s.loadDemo);
  const startAsGuest = useAppStore(s => s.startAsGuest);
  const linking = useAppStore(s => s.profile !== null && !s.isDemo);
  const loggedIn = useAuth(s => s.userId !== null);
  const [mode, setMode] = useState<Mode>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const address = email.trim().toLowerCase();
  const signup = mode === 'signup';

  useEffect(() => {
    if (linking && loggedIn && navigation.canGoBack()) navigation.goBack();
  }, [linking, loggedIn, navigation]);

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = () =>
    run(() =>
      signup
        ? signUpWithEmail(address, password)
        : logInWithEmail(address, password),
    );

  const forgot = () =>
    run(async () => {
      await sendPasswordReset(address);
      Alert.alert(
        'Check your email',
        `We sent a link to ${address} to set a new password. Check spam too.`,
      );
    });

  const social = googleAvailable || appleAvailable;
  const canSubmit = EMAIL.test(address) && password.length >= MIN_PASSWORD;

  return (
    <Screen>
      <SectionHeader
        title={signup ? 'Create your account' : 'Log in'}
        caption={
          signup
            ? 'Your account keeps your plan safe, so you can log in on a new phone and pick up where you left off.'
            : 'Welcome back. Your plan will load onto this phone.'
        }
      />
      {appleAvailable ? (
        <Button
          label="Continue with Apple"
          icon="logo-apple"
          onPress={() => run(continueWithApple)}
          disabled={busy}
        />
      ) : null}
      {googleAvailable ? (
        <Button
          label="Continue with Google"
          icon="logo-google"
          onPress={() => run(continueWithGoogle)}
          disabled={busy}
        />
      ) : null}
      {social ? (
        <View style={styles.divider}>
          <View style={[styles.line, { backgroundColor: c.border }]} />
          <AppText variant="caption" color="textMuted">
            or use your email
          </AppText>
          <View style={[styles.line, { backgroundColor: c.border }]} />
        </View>
      ) : null}
      <Field
        label="Email"
        kind="email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
      />
      <Field
        label="Password"
        kind={signup ? 'new-password' : 'password'}
        value={password}
        onChangeText={setPassword}
        placeholder={signup ? `At least ${MIN_PASSWORD} characters` : ''}
        error={error ?? undefined}
      />
      <Button
        label={signup ? 'Create account' : 'Log in'}
        icon={signup ? 'person-add-outline' : 'log-in-outline'}
        onPress={submit}
        loading={busy}
        disabled={busy || !canSubmit}
      />
      <View style={styles.row}>
        <Button
          label={signup ? 'I already have an account' : 'Create a new account'}
          variant="ghost"
          compact
          onPress={() => {
            setMode(signup ? 'login' : 'signup');
            setError(null);
          }}
          disabled={busy}
        />
        {!signup ? (
          <Button
            label="Forgot password?"
            variant="ghost"
            compact
            onPress={forgot}
            disabled={busy || !EMAIL.test(address)}
          />
        ) : null}
      </View>
      {linking ? (
        <AppText variant="caption" color="textMuted" align="center">
          New account: your plan on this phone is saved to it. Logging into an
          existing account replaces the plan on this phone with that account’s.
        </AppText>
      ) : (
        <>
          <Button
            label="Continue without an account"
            variant="ghost"
            compact
            onPress={startAsGuest}
          />
          <Button
            label="Just look around with a sample profile"
            variant="ghost"
            compact
            onPress={loadDemo}
          />
          <AppText variant="caption" color="textMuted" align="center">
            Without an account, your plan stays on this phone; you can back it
            up later from Settings.
          </AppText>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: space.md,
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
});
