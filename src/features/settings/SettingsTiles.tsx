import { Ionicons } from '@expo/vector-icons';
import { Alert, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText, Button, Tile, TileHead, space, useColors } from '@/design';
import type { Profile } from '@/domain/profile';
import { trainingWeekdays } from '@/domain/workouts';
import { refreshHealth } from '@/features/health/use-health-sync';
import { formatTime, shiftTime } from '@/features/onboarding/flow';
import { useIsPro } from '@/features/premium/use-premium';
import { useNavigation } from '@/navigation/nav';
import { useAuth } from '@/services/account';
import {
  connectHealth,
  healthAvailability,
  installHealthConnect,
  openHealthSettings,
} from '@/services/health';
import { isBackendConfigured } from '@/services/firebase';
import {
  discardFailed,
  retryFailed,
  useFailedSync,
  usePendingSyncCount,
  useSyncError,
} from '@/services/sync';
import { useAppStore } from '@/store/app-store';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const healthName = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';

/** On/off, time and weekdays of the full-screen workout alarm. */
export function WorkoutAlarmTile({
  profile,
  onToggle,
  onTest,
}: {
  profile: Profile;
  onToggle: (on: boolean) => void;
  onTest: () => void;
}) {
  const c = useColors();
  const updateProfile = useAppStore(s => s.updateProfile);
  const alarmOn = profile.reminders.workout;
  const shift = (minutes: number) =>
    updateProfile({ workoutTime: shiftTime(profile.workoutTime, minutes) });

  return (
    <Tile tone={alarmOn ? 'primarySoft' : 'surface'}>
      <View style={styles.row}>
        <TileHead icon="alarm" label="Workout alarm" color="primary" />
        <Switch
          accessibilityLabel="Workout alarm"
          value={alarmOn}
          onValueChange={onToggle}
          trackColor={{ true: c.primary, false: c.surfaceAlt }}
        />
      </View>
      {alarmOn ? (
        <>
          <View style={styles.timeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Earlier alarm"
              onPress={() => shift(-15)}
              hitSlop={8}
            >
              <Ionicons name="remove-circle-outline" size={24} color={c.primary} />
            </Pressable>
            <AppText variant="heading" style={styles.flex} align="center">
              {formatTime(profile.workoutTime)}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Later alarm"
              onPress={() => shift(15)}
              hitSlop={8}
            >
              <Ionicons name="add-circle-outline" size={24} color={c.primary} />
            </Pressable>
          </View>
          <AppText variant="caption" color="textMuted" numberOfLines={2}>
            {trainingWeekdays(profile.daysPerWeek)
              .map(d => DAY_NAMES[d])
              .join(' · ')}
          </AppText>
          <Pressable accessibilityRole="button" onPress={onTest} hitSlop={6}>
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
  );
}

/** Turns reading steps, active calories and sleep from Apple Health / Health Connect on and off. */
export function HealthSyncTile() {
  const c = useColors();
  const healthLinked = useAppStore(s => s.healthLinked);
  const setHealthLinked = useAppStore(s => s.setHealthLinked);
  const isPro = useIsPro();
  const navigation = useNavigation();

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
    if (!isPro) return navigation.navigate('Premium', { feature: 'health_sync' });
    const available = await healthAvailability();
    if (available === 'missing' || available === 'update') {
      Alert.alert(
        available === 'missing' ? 'Install Health Connect' : 'Update Health Connect',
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
      return Alert.alert('Not available', `${healthName} isn’t available on this device.`);
    try {
      if (!(await connectHealth()))
        return Alert.alert(
          'No access given',
          `Allow FitBuddy to read steps, active calories or sleep in ${healthName}.`,
        );
      setHealthLinked(true);
      refreshHealth(true);
    } catch (e) {
      Alert.alert('Couldn’t connect', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Tile tone={healthLinked ? 'primarySoft' : 'surface'}>
      <View style={styles.row}>
        <TileHead icon="fitness" label={`${healthName} sync`} color="primary" />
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
  );
}

/** Backup status: what is waiting to upload, and changes the server refused. */
export function SyncTile() {
  const isDemo = useAppStore(s => s.isDemo);
  const loggedIn = useAuth(s => s.userId !== null);
  const pendingSync = usePendingSyncCount();
  const failedSync = useFailedSync();
  const syncError = useSyncError();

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

  const confirmDiscardFailed = () =>
    Alert.alert(
      'Skip these changes?',
      'They stay on this phone but won’t be in your backup or on your other devices.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Skip', style: 'destructive', onPress: discardFailed },
      ],
    );

  return (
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
        <View style={styles.gap}>
          <AppText variant="small" color="danger">
            {failedSync.length} change{failedSync.length === 1 ? '' : 's'}{' '}
            couldn’t be backed up ({failedSync[0].error}). They’re still on this
            phone.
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
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  actions: { flexDirection: 'row', gap: space.md },
});
