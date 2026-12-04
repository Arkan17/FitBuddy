import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  View,
} from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import {
  AppText,
  Banner,
  BentoRow,
  Button,
  Chip,
  Screen,
  Sheet,
  Stepper,
  Tile,
  TileHead,
  space,
  useColors,
} from '@/design';
import {
  CONDITION_LABELS,
  GOAL_LABELS,
  type Goal,
  type ReminderPrefs,
  type TrainingLocation,
} from '@/domain/profile';
import { toISODate } from '@/domain/streaks';
import { trainingWeekdays } from '@/domain/workouts';
import { formatTime, shiftTime } from '@/features/onboarding/flow';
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
import { refreshHealth } from '@/features/health/use-health-sync';
import { exportData, type ExportKind } from '@/services/export';
import {
  connectHealth,
  healthAvailability,
  installHealthConnect,
  openHealthSettings,
} from '@/services/health';
import { forgetGoogleAccount } from '@/services/social-login';
import { isBackendConfigured } from '@/services/supabase';
import {
  discardFailed,
  retryFailed,
  useFailedSync,
  usePendingSyncCount,
  useSyncError,
} from '@/services/sync';
import { useAppStore } from '@/store/app-store';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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
  const updateProfile = useAppStore(s => s.updateProfile);
  const accountEmail = useAuth(s => s.email);
  const loggedIn = useAuth(s => s.userId !== null);
  const healthLinked = useAppStore(s => s.healthLinked);
  const setHealthLinked = useAppStore(s => s.setHealthLinked);
  const pendingSync = usePendingSyncCount();
  const failedSync = useFailedSync();
  const syncError = useSyncError();
  const [perms, setPerms] = useState<AlarmPermissions | null>(null);
  const [showEditProfile, setShowEditProfile] = useState(false);

  // Edit profile draft state
  const [editWeight, setEditWeight] = useState(profile ? profile.weightKg : 70);
  const [editHeight, setEditHeight] = useState(
    profile ? profile.heightCm : 170,
  );
  const [editAge, setEditAge] = useState(profile ? profile.age : 25);
  const [editGoal, setEditGoal] = useState<Goal>(
    profile ? profile.goal : 'fat_loss',
  );
  const [editLocation, setEditLocation] = useState<TrainingLocation>(
    profile ? profile.location : 'home',
  );
  const [editDays, setEditDays] = useState(profile ? profile.daysPerWeek : 3);
  const [editMinutes, setEditMinutes] = useState(
    profile ? profile.sessionMinutes : 30,
  );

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

  const confirmDiscardFailed = () =>
    Alert.alert(
      'Skip these changes?',
      'They stay on this phone but won’t be in your backup or on your other devices.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Skip', style: 'destructive', onPress: discardFailed },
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

  const healthName = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';
  const setHealth = async (on: boolean) => {
    if (!on) {
      setHealthLinked(false);
      Alert.alert(
        'Health sync is off',
        `FitBuddy has stopped reading. To remove its access completely, open ${healthName}.`,
        [
          { text: 'OK', style: 'cancel' },
          { text: `Open ${healthName}`, onPress: openHealthSettings },
        ],
      );
      return;
    }
    const available = await healthAvailability();
    if (available === 'missing' || available === 'update') {
      Alert.alert(
        available === 'missing'
          ? 'Install Health Connect'
          : 'Update Health Connect',
        'Health Connect is the Android app that shares steps and sleep from your phone and watch (Noise, boAt, Samsung, Fitbit and others).',
        [
          { text: 'Not now', style: 'cancel' },
          {
            text: available === 'missing' ? 'Install' : 'Update',
            onPress: installHealthConnect,
          },
        ],
      );
      return;
    }
    if (available !== 'ok')
      return Alert.alert(
        'Not available',
        `${healthName} isn’t available on this device.`,
      );
    try {
      if (!(await connectHealth()))
        return Alert.alert(
          'No access given',
          `Allow FitBuddy to read steps, active calories or sleep in ${healthName}.`,
        );
      setHealthLinked(true);
      refreshHealth(true);
    } catch (e) {
      Alert.alert(
        'Couldn’t connect',
        e instanceof Error ? e.message : String(e),
      );
    }
  };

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

  const handleSaveProfile = () => {
    updateProfile({
      weightKg: editWeight,
      heightCm: editHeight,
      age: editAge,
      goal: editGoal,
      location: editLocation,
      daysPerWeek: editDays,
      sessionMinutes: editMinutes,
    });
    setShowEditProfile(false);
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
  const syncLine = isDemo
    ? 'Sample profile · stays on this phone'
    : !isBackendConfigured
    ? 'Stored only on this phone'
    : canBackUp
    ? 'Stored only on this phone · log in to back it up'
    : pendingSync
    ? `${pendingSync} change${pendingSync === 1 ? '' : 's'} waiting to sync`
    : 'Everything is backed up';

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

      <BentoRow>
        <ProgramTile
          program={profile.program}
          today={toISODate(new Date())}
          onPress={() => navigation.navigate('Programs')}
        />
        <Tile tone={alarmOn ? 'primarySoft' : 'surface'}>
          <View style={styles.alarmHead}>
            <TileHead icon="alarm" label="Workout alarm" color="primary" />
            <Switch
              accessibilityLabel="Workout alarm"
              value={alarmOn}
              onValueChange={setAlarm}
              trackColor={{ true: c.primary, false: c.surfaceAlt }}
            />
          </View>
          {alarmOn ? (
            <>
              <View style={styles.timeRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Earlier alarm"
                  onPress={() =>
                    updateProfile({
                      workoutTime: shiftTime(profile.workoutTime, -15),
                    })
                  }
                  hitSlop={8}
                >
                  <Ionicons
                    name="remove-circle-outline"
                    size={24}
                    color={c.primary}
                  />
                </Pressable>
                <AppText variant="heading" style={styles.flex} align="center">
                  {formatTime(profile.workoutTime)}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Later alarm"
                  onPress={() =>
                    updateProfile({
                      workoutTime: shiftTime(profile.workoutTime, 15),
                    })
                  }
                  hitSlop={8}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={24}
                    color={c.primary}
                  />
                </Pressable>
              </View>
              <AppText variant="caption" color="textMuted" numberOfLines={2}>
                {trainingWeekdays(profile.daysPerWeek)
                  .map(d => DAY_NAMES[d])
                  .join(' · ')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={runTest}
                hitSlop={6}
              >
                <AppText variant="caption" color="primary">
                  Test (rings in 5 s)
                </AppText>
              </Pressable>
            </>
          ) : (
            <AppText variant="caption" color="textMuted">
              Off. Turn on to get a full-screen alarm at workout time.
            </AppText>
          )}
        </Tile>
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

      {!isDemo ? (
        <Tile tone={healthLinked ? 'primarySoft' : 'surface'}>
          <View style={styles.alarmHead}>
            <TileHead
              icon="fitness"
              label={`${healthName} sync`}
              color="primary"
            />
            <Switch
              accessibilityLabel={`${healthName} sync`}
              value={healthLinked}
              onValueChange={setHealth}
              trackColor={{ true: c.primary, false: c.surfaceAlt }}
            />
          </View>
          <AppText variant="caption" color="textMuted">
            {healthLinked
              ? `Reading steps, active calories and sleep from ${healthName}. Sleep fills in days you haven’t logged yourself. Read-only: FitBuddy never writes to it.`
              : `Bring in steps, active calories and sleep from your phone or smartwatch via ${healthName}.`}
          </AppText>
        </Tile>
      ) : null}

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
        <Tile tone={pendingSync && !isDemo ? 'accentSoft' : 'surface'}>
          <TileHead
            icon={pendingSync && !isDemo ? 'cloud-upload' : 'cloud-done'}
            label="Sync"
            color="primary"
          />
          <AppText variant="small">{syncLine}</AppText>
          {pendingSync && syncError && !isDemo ? (
            <AppText variant="caption" color="textMuted">
              Can’t reach the server right now · retrying automatically
            </AppText>
          ) : null}
          {failedSync.length && !isDemo ? (
            <View style={styles.syncFailed}>
              <AppText variant="small" color="danger">
                {failedSync.length} change{failedSync.length === 1 ? '' : 's'}{' '}
                couldn’t be backed up ({failedSync[0].error}). They’re still on
                this phone.
              </AppText>
              <View style={styles.actions}>
                <View style={styles.flex}>
                  <Button
                    label="Try again"
                    icon="refresh"
                    compact
                    variant="secondary"
                    onPress={retryFailed}
                  />
                </View>
                <View style={styles.flex}>
                  <Button
                    label="Skip them"
                    compact
                    variant="ghost"
                    onPress={confirmDiscardFailed}
                  />
                </View>
              </View>
            </View>
          ) : null}
          <AppText variant="caption" color="textMuted">
            Private to your account. We never guess body fat from photos.
          </AppText>
        </Tile>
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
            v1.0.0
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

      {/* Edit Profile Sheet */}
      <Sheet
        visible={showEditProfile}
        onClose={() => setShowEditProfile(false)}
        title="Edit Profile"
        subtitle="Update your stats and training preferences. Targets will adjust automatically."
      >
        <Stepper
          label="Weight (kg)"
          value={`${editWeight} kg`}
          onDecrement={() =>
            setEditWeight(w => Math.max(30, Math.round((w - 0.5) * 10) / 10))
          }
          onIncrement={() =>
            setEditWeight(w => Math.min(250, Math.round((w + 0.5) * 10) / 10))
          }
        />
        <Stepper
          label="Height (cm)"
          value={`${editHeight} cm`}
          onDecrement={() => setEditHeight(h => Math.max(120, h - 1))}
          onIncrement={() => setEditHeight(h => Math.min(220, h + 1))}
        />
        <Stepper
          label="Age"
          value={`${editAge} yrs`}
          onDecrement={() => setEditAge(a => Math.max(18, a - 1))}
          onIncrement={() => setEditAge(a => Math.min(80, a + 1))}
        />

        <AppText variant="bodyStrong" style={{ marginTop: space.sm }}>
          Primary Goal:
        </AppText>
        <View style={styles.wrap}>
          {(['fat_loss', 'muscle_gain', 'recomposition'] as Goal[]).map(g => (
            <Chip
              key={g}
              label={GOAL_LABELS[g]}
              selected={editGoal === g}
              onPress={() => setEditGoal(g)}
            />
          ))}
        </View>

        <AppText variant="bodyStrong" style={{ marginTop: space.sm }}>
          Training Location:
        </AppText>
        <View style={styles.wrap}>
          {(['home', 'gym'] as TrainingLocation[]).map(loc => (
            <Chip
              key={loc}
              label={loc === 'home' ? 'Home' : 'Gym'}
              selected={editLocation === loc}
              onPress={() => setEditLocation(loc)}
            />
          ))}
        </View>

        <Stepper
          label="Workout days / week"
          value={`${editDays} days`}
          onDecrement={() => setEditDays(d => Math.max(2, d - 1))}
          onIncrement={() => setEditDays(d => Math.min(6, d + 1))}
        />

        <Stepper
          label="Session duration"
          value={`${editMinutes} min`}
          onDecrement={() =>
            setEditMinutes(m => (m === 60 ? 45 : m === 45 ? 30 : 20))
          }
          onIncrement={() =>
            setEditMinutes(m => (m === 20 ? 30 : m === 30 ? 45 : 60))
          }
        />

        <Button
          label="Save Changes"
          icon="checkmark"
          onPress={handleSaveProfile}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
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
