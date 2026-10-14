import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import { AppText, Banner, BentoRow, Button, Chip, Screen, Sheet, Stepper, Tile, TileHead, radius, space, useColors } from '@/design';
import { GOAL_LABELS, type Goal, type TrainingLocation } from '@/domain/profile';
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
import { deleteAccount, friendlyAuthError, signOut, startOver as startOverEverywhere, useAuth } from '@/services/account';
import { forgetGoogleAccount } from '@/services/social-login';
import { isBackendConfigured } from '@/services/supabase';
import { usePendingSyncCount } from '@/services/sync';
import { useAppStore } from '@/store/app-store';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function SettingsScreen() {
  const c = useColors();
  const { focusAreas } = useCatalog();
  const navigation = useNavigation<RootScreenProps<'Settings'>['navigation']>();
  const profile = useAppStore((s) => s.profile);
  const isDemo = useAppStore((s) => s.isDemo);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const accountEmail = useAuth((s) => s.email);
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const pendingSync = usePendingSyncCount();
  const [perms, setPerms] = useState<AlarmPermissions | null>(null);
  const [showEditProfile, setShowEditProfile] = useState(false);

  // Edit profile draft state
  const [editWeight, setEditWeight] = useState(profile ? profile.weightKg : 70);
  const [editHeight, setEditHeight] = useState(profile ? profile.heightCm : 170);
  const [editAge, setEditAge] = useState(profile ? profile.age : 25);
  const [editGoal, setEditGoal] = useState<Goal>(profile ? profile.goal : 'fat_loss');
  const [editLocation, setEditLocation] = useState<TrainingLocation>(profile ? profile.location : 'home');
  const [editDays, setEditDays] = useState(profile ? profile.daysPerWeek : 3);
  const [editMinutes, setEditMinutes] = useState(profile ? profile.sessionMinutes : 30);

  const refreshPerms = useCallback(() => {
    getAlarmPermissions().then(setPerms).catch(() => {});
  }, []);

  useEffect(() => {
    refreshPerms();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refreshPerms());
    return () => sub.remove();
  }, [refreshPerms]);

  const attempt = (task: () => Promise<void>) => () => task().catch((e) => Alert.alert('Couldn’t finish that', friendlyAuthError(e)));

  const startOver = () => {
    Alert.alert('Start over?', 'This clears your profile and history from this phone and your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Start over', style: 'destructive', onPress: attempt(startOverEverywhere) },
    ]);
  };

  const confirmSignOut = () => {
    Alert.alert('Log out?', 'Your plan stays saved in your account. Log in again with your email to get it back.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: attempt(() => signOut().then(forgetGoogleAccount)) },
    ]);
  };

  const confirmDelete = () => {
    Alert.alert('Delete your account?', 'Your account and everything saved in it are deleted for good. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: attempt(deleteAccount) },
    ]);
  };

  if (!profile) return null;
  const alarmOn = profile.reminders.workout;

  const setAlarm = async (on: boolean) => {
    if (on) setPerms(await requestAlarmPermissions());
    updateProfile({ reminders: { ...profile.reminders, workout: on } });
  };

  const runTest = async () => {
    const p = await requestAlarmPermissions();
    setPerms(p);
    if (!p.notifications) return Alert.alert('Notifications are off', 'Allow notifications for FitBuddy in system settings to hear the alarm.');
    await testAlarm(5);
    Alert.alert('Test alarm set', 'It will ring in 5 seconds. Lock your phone to see the full-screen alarm.');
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
    ['Focus', profile.focusAreas.map((k) => focusAreas.find((f) => f.key === k)?.label ?? k).join(', ')],
    ['Age', `${profile.age} years`],
    ['Height', `${profile.heightCm} cm`],
    ['Weight', `${profile.weightKg} kg`],
    ['Training', `${profile.location === 'home' ? 'Home' : 'Gym'} · ${profile.daysPerWeek} days · ${profile.sessionMinutes} min`],
  ];

  const showAccount = isBackendConfigured && !isDemo;
  const syncLine = isDemo
    ? 'Sample profile · stays on this phone'
    : !isBackendConfigured
      ? 'Stored only on this phone'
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
              {(profile.displayName || accountEmail || 'F').charAt(0).toUpperCase()}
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
          <Button label="Edit" icon="create-outline" compact variant="secondary" onPress={() => setShowEditProfile(true)} />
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
        <ProgramTile program={profile.program} today={toISODate(new Date())} onPress={() => navigation.navigate('Programs')} />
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
                  onPress={() => updateProfile({ workoutTime: shiftTime(profile.workoutTime, -15) })}
                  hitSlop={8}>
                  <Ionicons name="remove-circle-outline" size={24} color={c.primary} />
                </Pressable>
                <AppText variant="heading" style={styles.flex} align="center">
                  {formatTime(profile.workoutTime)}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Later alarm"
                  onPress={() => updateProfile({ workoutTime: shiftTime(profile.workoutTime, 15) })}
                  hitSlop={8}>
                  <Ionicons name="add-circle-outline" size={24} color={c.primary} />
                </Pressable>
              </View>
              <AppText variant="caption" color="textMuted" numberOfLines={2}>
                {trainingWeekdays(profile.daysPerWeek).map((d) => DAY_NAMES[d]).join(' · ')}
              </AppText>
              <Pressable accessibilityRole="button" onPress={runTest} hitSlop={6}>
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

      {alarmOn && perms && !perms.notifications ? (
        <Banner tone="caution" title="Notifications are blocked">
          Allow notifications for FitBuddy in system settings, or the alarm can’t ring.
        </Banner>
      ) : null}

      {alarmOn && perms && perms.notifications && !perms.exactAlarms && Platform.OS === 'android' ? (
        <Banner tone="caution" title="Allow exact alarms for on-time ringing">
          <View style={styles.gap}>
            <AppText variant="small">Without this, Android may delay the alarm by several minutes.</AppText>
            <Pressable accessibilityRole="button" onPress={openExactAlarmSettings}>
              <AppText variant="bodyStrong" color="primary">
                Open settings
              </AppText>
            </Pressable>
          </View>
        </Banner>
      ) : null}

      <BentoRow>
        <Tile>
          <TileHead icon="contrast" label="Appearance" color="primary" />
          <View style={styles.segment}>
            {(['system', 'light', 'dark'] as const).map((mode) => {
              const on = themeMode === mode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={mode === 'system' ? 'Use system theme' : `${mode} theme`}
                  onPress={() => setThemeMode(mode)}
                  style={[styles.segmentItem, { backgroundColor: on ? c.primary : c.surfaceAlt }]}>
                  <Ionicons
                    name={mode === 'system' ? 'phone-portrait-outline' : mode === 'light' ? 'sunny-outline' : 'moon-outline'}
                    size={18}
                    color={on ? c.onPrimary : c.text}
                  />
                </Pressable>
              );
            })}
          </View>
          <AppText variant="caption" color="textMuted">
            {themeMode === 'system' ? 'Follows your phone' : themeMode === 'light' ? 'Light' : 'Dark'}
          </AppText>
        </Tile>
        <Tile tone={pendingSync && !isDemo ? 'accentSoft' : 'surface'}>
          <TileHead icon={pendingSync && !isDemo ? 'cloud-upload' : 'cloud-done'} label="Sync" color="primary" />
          <AppText variant="small">{syncLine}</AppText>
          <AppText variant="caption" color="textMuted">
            Private to your account. We never guess body fat from photos.
          </AppText>
        </Tile>
      </BentoRow>

      {/* Focus areas */}
      <Tile>
        <TileHead icon="body" label="Focus areas · extra exercises for these" color="primary" />
        <View style={styles.wrap}>
          {focusAreas.map((f) => (
            <Chip
              key={f.key}
              label={f.label}
              selected={profile.focusAreas.includes(f.key)}
              onPress={() => {
                const isWhole = !f.muscles.length;
                const specific = profile.focusAreas.filter((k) => focusAreas.find((x) => x.key === k)?.muscles.length);
                const next = isWhole ? [f.key] : specific.includes(f.key) ? specific.filter((k) => k !== f.key) : [...specific, f.key];
                updateProfile({ focusAreas: next.length ? next : [focusAreas.find((x) => !x.muscles.length)?.key ?? f.key] });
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
          “Designed and developed with passion for everyday fitness. Consistency beats perfection every single day.”
        </AppText>
      </Tile>

      {/* Account actions */}
      <View style={styles.actions}>
        {showAccount ? (
          <View style={styles.flex}>
            <Button label="Log out" icon="log-out-outline" variant="secondary" compact onPress={confirmSignOut} />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button label="Start over" icon="refresh" variant="secondary" compact onPress={startOver} />
        </View>
      </View>
      {showAccount ? <Button label="Delete my account" variant="ghost" compact onPress={confirmDelete} /> : null}

      {/* Edit Profile Sheet */}
      <Sheet
        visible={showEditProfile}
        onClose={() => setShowEditProfile(false)}
        title="Edit Profile"
        subtitle="Update your stats and training preferences. Targets will adjust automatically.">
        <Stepper
          label="Weight (kg)"
          value={`${editWeight} kg`}
          onDecrement={() => setEditWeight((w) => Math.max(30, Math.round((w - 0.5) * 10) / 10))}
          onIncrement={() => setEditWeight((w) => Math.min(250, Math.round((w + 0.5) * 10) / 10))}
        />
        <Stepper
          label="Height (cm)"
          value={`${editHeight} cm`}
          onDecrement={() => setEditHeight((h) => Math.max(120, h - 1))}
          onIncrement={() => setEditHeight((h) => Math.min(220, h + 1))}
        />
        <Stepper
          label="Age"
          value={`${editAge} yrs`}
          onDecrement={() => setEditAge((a) => Math.max(18, a - 1))}
          onIncrement={() => setEditAge((a) => Math.min(80, a + 1))}
        />

        <AppText variant="bodyStrong" style={{ marginTop: space.sm }}>
          Primary Goal:
        </AppText>
        <View style={styles.wrap}>
          {(['fat_loss', 'muscle_gain', 'recomposition'] as Goal[]).map((g) => (
            <Chip key={g} label={GOAL_LABELS[g]} selected={editGoal === g} onPress={() => setEditGoal(g)} />
          ))}
        </View>

        <AppText variant="bodyStrong" style={{ marginTop: space.sm }}>
          Training Location:
        </AppText>
        <View style={styles.wrap}>
          {(['home', 'gym'] as TrainingLocation[]).map((loc) => (
            <Chip key={loc} label={loc === 'home' ? 'Home' : 'Gym'} selected={editLocation === loc} onPress={() => setEditLocation(loc)} />
          ))}
        </View>

        <Stepper
          label="Workout days / week"
          value={`${editDays} days`}
          onDecrement={() => setEditDays((d) => Math.max(2, d - 1))}
          onIncrement={() => setEditDays((d) => Math.min(6, d + 1))}
        />

        <Stepper
          label="Session duration"
          value={`${editMinutes} min`}
          onDecrement={() => setEditMinutes((m) => (m === 60 ? 45 : m === 45 ? 30 : 20))}
          onIncrement={() => setEditMinutes((m) => (m === 20 ? 30 : m === 30 ? 45 : 60))}
        />

        <Button label="Save Changes" icon="checkmark" onPress={handleSaveProfile} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, marginTop: space.sm },
  fact: { width: '50%', paddingRight: space.sm, gap: 2 },
  alarmHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  segment: { flexDirection: 'row', gap: space.xs, marginTop: 'auto' },
  segmentItem: { flex: 1, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  devHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  devIconCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: space.md },
});
