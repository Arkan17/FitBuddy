import { useNavigation } from '@/navigation/nav';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import { APP_VERSION } from '@/config/version';
import {
  AppText,
  Banner,
  BentoRow,
  Button,
  Chip,
  Screen,
  Tile,
  TileHead,
  space,
  useColors,
} from '@/design';
import { CONDITION_LABELS, GOAL_LABELS, type ReminderPrefs } from '@/domain/profile';
import { toISODate } from '@/domain/streaks';
import { useIsPro } from '@/features/premium/use-premium';
import { EditProfileSheet } from '@/features/settings/EditProfileSheet';
import { HealthSyncTile, SyncTile, WorkoutAlarmTile } from '@/features/settings/SettingsTiles';
import { ProgramTile } from '@/features/today/bento';
import type { RootScreenProps } from '@/navigation/types';
import {
  getAlarmPermissions,
  openExactAlarmSettings,
  requestAlarmPermissions,
  testAlarm,
  type AlarmPermissions,
} from '@/services/alarm';
import {
  deleteAccount,
  friendlyAuthError,
  signOut,
  startOver as startOverEverywhere,
  useAuth,
} from '@/services/account';
import { exportData, type ExportKind } from '@/services/export';
import { forgetGoogleAccount } from '@/services/social-login';
import { isBackendConfigured } from '@/services/firebase';
import { useAppStore } from '@/store/app-store';

const NUDGES: {
  key: Exclude<keyof ReminderPrefs, 'workout'>;
  label: string;
  hint: string;
}[] = [
  {
    key: 'water',
    label: 'Water',
    hint: 'Every 2 hours while you’re awake; stops once you hit 8 glasses',
  },
  {
    key: 'meals',
    label: 'Meals',
    hint: 'At breakfast, lunch and dinner time; skipped once a meal is logged, or when you log it on your own most days',
  },
  { key: 'sleep', label: 'Wind-down', hint: '30 minutes before bedtime' },
  { key: 'weighIn', label: 'Weigh-in', hint: 'Sunday morning' },
];

export function SettingsScreen() {
  const c = useColors();
  const { focusAreas } = useCatalog();
  const navigation = useNavigation<RootScreenProps<'Settings'>['navigation']>();
  const profile = useAppStore(s => s.profile);
  const isDemo = useAppStore(s => s.isDemo);
  const isPro = useIsPro();
  const updateProfile = useAppStore(s => s.updateProfile);
  const accountEmail = useAuth(s => s.email);
  const loggedIn = useAuth(s => s.userId !== null);
  const [perms, setPerms] = useState<AlarmPermissions | null>(null);
  const [showEditProfile, setShowEditProfile] = useState(false);

  const refreshPerms = useCallback(() => {
    getAlarmPermissions()
      .then(setPerms)
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshPerms();
    const sub = AppState.addEventListener(
      'change',
      s => s === 'active' && refreshPerms(),
    );
    return () => sub.remove();
  }, [refreshPerms]);

  const attempt = (task: () => Promise<void>) => () =>
    task().catch(e =>
      Alert.alert('Couldn’t finish that', friendlyAuthError(e)),
    );

  const startOver = () => {
    Alert.alert(
      'Start over?',
      'This clears your profile and history from this phone and your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start over',
          style: 'destructive',
          onPress: attempt(startOverEverywhere),
        },
      ],
    );
  };

  const confirmSignOut = () => {
    Alert.alert(
      'Log out?',
      'Your plan stays saved in your account. Log in again with your email to get it back. Progress photos are kept only on this phone, so they will be removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: attempt(() => signOut().then(forgetGoogleAccount)),
        },
      ],
    );
  };

  const runExport = async (kind: ExportKind) => {
    if (!isPro) return navigation.navigate('Premium', { feature: 'data_export' });
    try {
      const where = await exportData(kind);
      if (where === 'downloads')
        Alert.alert(
          'Saved to Downloads',
          'Open the Files app and look in Downloads for your FitBuddy file.',
        );
    } catch (e) {
      Alert.alert(
        'Couldn’t save your data',
        e instanceof Error ? e.message : String(e),
      );
    }
  };

  const chooseExport = () =>
    Alert.alert(
      'Download your data',
      'A copy of your profile, logs and plans. Progress photos stay on this phone and aren’t included.',
      [
        { text: 'Everything (JSON)', onPress: () => runExport('json') },
        { text: 'Daily log (spreadsheet)', onPress: () => runExport('csv') },
        { text: 'Cancel', style: 'cancel' },
      ],
    );

  const confirmDelete = () => {
    Alert.alert(
      'Delete your account?',
      'Your account and everything saved in it are deleted for good. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: attempt(deleteAccount),
        },
      ],
    );
  };

  if (!profile) return null;
  const alarmOn = profile.reminders.workout;


  const nudgesOn = NUDGES.some(n => profile.reminders[n.key]);
  const setNudge = async (key: (typeof NUDGES)[number]['key'], on: boolean) => {
    if (on) setPerms(await requestAlarmPermissions());
    updateProfile({ reminders: { ...profile.reminders, [key]: on } });
  };

  const setAlarm = async (on: boolean) => {
    if (on) setPerms(await requestAlarmPermissions());
    updateProfile({ reminders: { ...profile.reminders, workout: on } });
  };

  const runTest = async () => {
    const p = await requestAlarmPermissions();
    setPerms(p);
    if (!p.notifications)
      return Alert.alert(
        'Notifications are off',
        'Allow notifications for FitBuddy in system settings to hear the alarm.',
      );
    await testAlarm(5);
    Alert.alert(
      'Test alarm set',
      'It will ring in 5 seconds. Lock your phone to see the full-screen alarm.',
    );
  };

  const rows: [string, string][] = [
    ['Goal', GOAL_LABELS[profile.goal]],
    [
      'Focus',
      profile.focusAreas
        .map(k => focusAreas.find(f => f.key === k)?.label ?? k)
        .join(', '),
    ],
    ['Age', `${profile.age} years`],
    ['Height', `${profile.heightCm} cm`],
    ['Weight', `${profile.weightKg} kg`],
    [
      'Training',
      `${profile.location === 'home' ? 'Home' : 'Gym'} · ${
        profile.daysPerWeek
      } days · ${profile.sessionMinutes} min`,
    ],
  ];

  const healthLine =
    [
      ...(profile.conditions ?? []).map(k => CONDITION_LABELS[k]),
      profile.pregnancy
        ? profile.pregnancy.stage === 'pregnant'
          ? 'Pregnant'
          : 'After birth'
        : null,
      profile.cycle ? 'Period tracking on' : null,
    ]
      .filter(Boolean)
      .join(' · ') || 'Conditions, period tracking, pregnancy. All optional.';

  const showAccount = isBackendConfigured && !isDemo && loggedIn;
  const canBackUp = isBackendConfigured && !isDemo && !loggedIn;

  return (
    <Screen edgeTop={false}>
      {/* Profile: who you are and your numbers at a glance. */}
      <Tile tone="hero">
        <View style={styles.profileTop}>
          <View style={[styles.avatar, { backgroundColor: c.accent }]}>
            <AppText variant="heading" style={{ color: c.hero }}>
              {(profile.displayName || accountEmail || 'F')
                .charAt(0)
                .toUpperCase()}
            </AppText>
          </View>
          <View style={styles.flex}>
            <AppText variant="heading" color="onHero" numberOfLines={1}>
              {profile.displayName || 'Your profile'}
            </AppText>
            {showAccount && accountEmail ? (
              <AppText variant="caption" color="onHeroMuted" numberOfLines={1}>
                {accountEmail}
              </AppText>
            ) : null}
          </View>
          <Button
            label="Edit"
            icon="create-outline"
            compact
            variant="secondary"
            onPress={() => setShowEditProfile(true)}
          />
        </View>
        <View style={styles.facts}>
          {rows.map(([k, v]) => (
            <View key={k} style={styles.fact}>
              <AppText variant="caption" color="onHeroMuted">
                {k}
              </AppText>
              <AppText variant="small" color="onHero" numberOfLines={2}>
                {v}
              </AppText>
            </View>
          ))}
        </View>
      </Tile>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="FitBuddy Pro"
        onPress={() => navigation.navigate('Premium')}
      >
        <Tile tone="accentSoft">
          <View style={styles.proRow}>
            <Ionicons name="sparkles" size={22} color={c.accent} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">FitBuddy Pro</AppText>
              <AppText variant="small" color="textMuted">
                {isPro
                  ? 'Pro is on. See what it includes.'
                  : 'Family kitchen, Mandi list, your own workouts, full history and more.'}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
          </View>
        </Tile>
      </Pressable>

      <BentoRow>
        <ProgramTile
          program={profile.program}
          today={toISODate(new Date())}
          onPress={() => navigation.navigate('Programs')}
        />
        <WorkoutAlarmTile profile={profile} onToggle={setAlarm} onTest={runTest} />
      </BentoRow>

      {isDemo && alarmOn ? (
        <AppText variant="small" color="textMuted">
          Alarms are scheduled for your own plan, not the sample profile.
        </AppText>
      ) : null}

      <Tile>
        <TileHead icon="notifications" label="Reminders" color="primary" />
        {NUDGES.map(n => (
          <View key={n.key} style={styles.alarmHead}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{n.label}</AppText>
              <AppText variant="caption" color="textMuted">
                {n.hint}
              </AppText>
            </View>
            <Switch
              accessibilityLabel={`${n.label} reminder`}
              value={!!profile.reminders[n.key]}
              onValueChange={on => setNudge(n.key, on)}
              trackColor={{ true: c.primary, false: c.surfaceAlt }}
            />
          </View>
        ))}
      </Tile>

      {!isDemo ? <HealthSyncTile /> : null}

      {(alarmOn || nudgesOn) && perms && !perms.notifications ? (
        <Banner tone="caution" title="Notifications are blocked">
          Allow notifications for FitBuddy in system settings, or reminders and
          the alarm can’t reach you.
        </Banner>
      ) : null}

      {alarmOn &&
      perms &&
      perms.notifications &&
      !perms.exactAlarms &&
      Platform.OS === 'android' ? (
        <Banner tone="caution" title="Allow exact alarms for on-time ringing">
          <View style={styles.gap}>
            <AppText variant="small">
              Without this, Android may delay the alarm by several minutes.
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={openExactAlarmSettings}
            >
              <AppText variant="bodyStrong" color="primary">
                Open settings
              </AppText>
            </Pressable>
          </View>
        </Banner>
      ) : null}

      <BentoRow>
        <SyncTile />
      </BentoRow>

      <Tile
        onPress={() => navigation.navigate('HealthProfile')}
        accessibilityLabel="Health details: conditions, period tracking, pregnancy"
      >
        <TileHead
          icon="medkit"
          label="Health details"
          color="primary"
          chevron
        />
        <AppText variant="small">{healthLine}</AppText>
      </Tile>

      {/* Focus areas */}
      <Tile>
        <TileHead
          icon="body"
          label="Focus areas · extra exercises for these"
          color="primary"
        />
        <View style={styles.wrap}>
          {focusAreas.map(f => (
            <Chip
              key={f.key}
              label={f.label}
              selected={profile.focusAreas.includes(f.key)}
              onPress={() => {
                const isWhole = !f.muscles.length;
                const specific = profile.focusAreas.filter(
                  k => focusAreas.find(x => x.key === k)?.muscles.length,
                );
                const next = isWhole
                  ? [f.key]
                  : specific.includes(f.key)
                  ? specific.filter(k => k !== f.key)
                  : [...specific, f.key];
                updateProfile({
                  focusAreas: next.length
                    ? next
                    : [focusAreas.find(x => !x.muscles.length)?.key ?? f.key],
                });
              }}
            />
          ))}
        </View>
      </Tile>

      {/* About */}
      <Tile tone="primarySoft">
        <View style={styles.devHeader}>
          <View style={[styles.devIconCircle, { backgroundColor: c.accent }]}>
            <Ionicons name="barbell" size={22} color={c.hero} />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Arkan Malik</AppText>
            <AppText variant="caption" color="primary">
              Creator · Lead Architect & Full-Stack Developer
            </AppText>
          </View>
          <AppText variant="caption" color="textMuted">
            v{APP_VERSION}
          </AppText>
        </View>
        <AppText variant="small" color="textMuted">
          “Designed and developed with passion for everyday fitness. Consistency
          beats perfection every single day.”
        </AppText>
      </Tile>

      {/* Account actions */}
      {!isDemo ? (
        <Button
          label="Download my data"
          icon="download-outline"
          variant="secondary"
          onPress={chooseExport}
        />
      ) : null}
      {canBackUp ? (
        <Button
          label="Back up your plan"
          icon="cloud-upload-outline"
          onPress={() => navigation.navigate('Account')}
        />
      ) : null}
      <View style={styles.actions}>
        {showAccount ? (
          <View style={styles.flex}>
            <Button
              label="Log out"
              icon="log-out-outline"
              variant="secondary"
              compact
              onPress={confirmSignOut}
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            label="Start over"
            icon="refresh"
            variant="secondary"
            compact
            onPress={startOver}
          />
        </View>
      </View>
      {showAccount ? (
        <Button
          label="Delete my account"
          variant="ghost"
          compact
          onPress={confirmDelete}
        />
      ) : null}

      <EditProfileSheet
        profile={profile}
        visible={showEditProfile}
        onClose={() => setShowEditProfile(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  proRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  gap: { gap: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: space.md,
    marginTop: space.sm,
  },
  fact: { width: '50%', paddingRight: space.sm, gap: 2 },
  alarmHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
  },
  devHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  devIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: space.md },
  syncFailed: { gap: space.sm },
});
