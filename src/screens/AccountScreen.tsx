import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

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
  RATE_LIMITED,
  friendlyAuthError,
  requestEmailCode,
  useAuth,
  verifyEmailCode,
} from '@/services/account';
import {
  appleAvailable,
  continueWithApple,
  continueWithGoogle,
  googleAvailable,
} from '@/services/social-login';
import { useAppStore } from '@/store/app-store';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Supabase refuses a new code for the same email within this window. */
const RESEND_SECONDS = 60;

/** Seconds left until `until` (epoch ms), ticking once a second while above zero. */
function useSecondsLeft(until: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);
  return Math.max(0, Math.ceil((until - now) / 1000));
}

/**
 * Sign up and log in are one flow: email, then the one-time code. Once the code checks out,
 * the root navigator moves on by itself (to onboarding for a new account, to the app otherwise).
 * A guest who already has a plan opens this from Settings to back it up; it closes on login.
 */
export function AccountScreen() {
  const c = useColors();
  const navigation = useNavigation();
  const loadDemo = useAppStore(s => s.loadDemo);
  const startAsGuest = useAppStore(s => s.startAsGuest);
  const linking = useAppStore(s => s.profile !== null && !s.isDemo);
  const loggedIn = useAuth(s => s.userId !== null);
  const [resendAt, setResendAt] = useState(0);
  const wait = useSecondsLeft(resendAt);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const address = email.trim().toLowerCase();

  useEffect(() => {
    if (linking && loggedIn && navigation.canGoBack()) navigation.goBack();
  }, [linking, loggedIn, navigation]);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      const message = friendlyAuthError(e);
      if (message === RATE_LIMITED)
        setResendAt(Date.now() + RESEND_SECONDS * 1000);
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      await requestEmailCode(address);
      setResendAt(Date.now() + RESEND_SECONDS * 1000);
      setSent(true);
      setCode('');
    });

  const loginWith = (login: () => Promise<unknown>) => () =>
    run(async () => {
      await login();
    });

  const verify = () => run(() => verifyEmailCode(address, code.trim()));

  const social = googleAvailable || appleAvailable;

  if (!sent) {
    return (
      <Screen>
        <SectionHeader
          title="Sign up or log in"
          caption={
            social
              ? 'New here? This creates your FitBuddy account. Already have one? You’ll pick up where you left off.'
              : 'Enter your email and we’ll send you a 6-digit code. New here? This creates your FitBuddy account. No password needed.'
          }
        />
        {appleAvailable ? (
          <Button
            label="Continue with Apple"
            icon="logo-apple"
            onPress={loginWith(continueWithApple)}
            disabled={busy}
          />
        ) : null}
        {googleAvailable ? (
          <Button
            label="Continue with Google"
            icon="logo-google"
            onPress={loginWith(continueWithGoogle)}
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
          error={error ?? undefined}
        />
        <Button
          label={wait ? `Send code (wait ${wait}s)` : 'Send code'}
          icon="mail-outline"
          onPress={sendCode}
          loading={busy}
          disabled={busy || wait > 0 || !EMAIL.test(address)}
        />
        {linking ? (
          <AppText variant="caption" color="textMuted" align="center">
            New email: your plan on this phone is saved to it. If the email
            already has a FitBuddy account, that account’s plan replaces the one
            on this phone.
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
              Your account keeps your plan safe, so you can log in on a new
              phone and pick up where you left off. Without one, your plan stays
              on this phone; you can back it up later from Settings.
            </AppText>
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <SectionHeader
        title="Enter your code"
        caption={`We sent a 6-digit code to ${address}. It can take a minute to arrive; check spam too.`}
      />
      <Field
        label="Code"
        kind="code"
        value={code}
        onChangeText={t => setCode(t.replace(/\D/g, ''))}
        placeholder="123456"
        error={error ?? undefined}
      />
      <Button
        label="Continue"
        icon="arrow-forward"
        onPress={verify}
        loading={busy}
        disabled={busy || code.trim().length < 6}
      />
      <View style={styles.row}>
        <Button
          label={wait ? `New code in ${wait}s` : 'Send a new code'}
          variant="ghost"
          compact
          onPress={sendCode}
          disabled={busy || wait > 0}
        />
        <Button
          label="Change email"
          variant="ghost"
          compact
          onPress={() => {
            setSent(false);
            setError(null);
          }}
          disabled={busy}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.md },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
});
