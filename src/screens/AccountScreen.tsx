import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Field, Screen, SectionHeader, space, useColors } from '@/design';
import { friendlyAuthError, requestEmailCode, verifyEmailCode } from '@/services/account';
import { appleAvailable, continueWithApple, continueWithGoogle, googleAvailable } from '@/services/social-login';
import { useAppStore } from '@/store/app-store';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sign up and log in are one flow: email, then the one-time code. Once the code checks out,
 * the root navigator moves on by itself (to onboarding for a new account, to the app otherwise).
 */
export function AccountScreen() {
  const c = useColors();
  const loadDemo = useAppStore((s) => s.loadDemo);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const address = email.trim().toLowerCase();

  const run = async (task: () => Promise<void>) => {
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

  const sendCode = () =>
    run(async () => {
      await requestEmailCode(address);
      setSent(true);
      setCode('');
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
          <Button label="Continue with Apple" icon="logo-apple" onPress={() => run(async () => void (await continueWithApple()))} disabled={busy} />
        ) : null}
        {googleAvailable ? (
          <Button label="Continue with Google" icon="logo-google" onPress={() => run(async () => void (await continueWithGoogle()))} disabled={busy} />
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
        <Field label="Email" kind="email" value={email} onChangeText={setEmail} placeholder="you@example.com" error={error ?? undefined} />
        <Button label="Send code" icon="mail-outline" onPress={sendCode} loading={busy} disabled={busy || !EMAIL.test(address)} />
        <Button label="Just look around with a sample profile" variant="ghost" compact onPress={loadDemo} />
        <AppText variant="caption" color="textMuted" align="center">
          Your account keeps your plan safe, so you can log in on a new phone and pick up where you left off.
        </AppText>
      </Screen>
    );
  }

  return (
    <Screen>
      <SectionHeader title="Enter your code" caption={`We sent a 6-digit code to ${address}. It can take a minute to arrive; check spam too.`} />
      <Field label="Code" kind="code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} placeholder="123456" error={error ?? undefined} />
      <Button label="Continue" icon="arrow-forward" onPress={verify} loading={busy} disabled={busy || code.trim().length < 6} />
      <View style={styles.row}>
        <Button label="Send a new code" variant="ghost" compact onPress={sendCode} disabled={busy} />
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
