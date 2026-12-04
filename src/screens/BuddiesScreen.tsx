import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Banner,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingState,
  ProgressBar,
  Screen,
  SectionHeader,
  radius,
  space,
  useColors,
} from '@/design';
import {
  challengeProgress,
  sharedStreak,
  weeklyBoard,
  type Member,
} from '@/domain/challenges';
import { toISODate } from '@/domain/streaks';
import { shortDate } from '@/features/progress/charts';
import { dismissNudges, useNudges } from '@/features/buddies/use-nudges';
import type { RootScreenProps } from '@/navigation/types';
import { useAuth } from '@/services/account';
import {
  NUDGE_HOUR,
  acceptInvite,
  createInvite,
  fetchBuddies,
  inviteMessage,
  removeBuddy,
  sendNudge,
  whatsappNudge,
  type Buddy,
} from '@/services/buddies';
import { shareOnWhatsApp } from '@/services/share';
import { isBackendConfigured } from '@/services/firebase';
import { selectActiveDates, useAppStore } from '@/store/app-store';

/**
 * Accountability buddies: invite a friend with a code, see each other's streak and whether
 * today's workout is done, and nudge them in the app or on WhatsApp.
 */
export function BuddiesScreen() {
  const loggedIn = useAuth(s => s.userId !== null);
  const navigation = useNavigation<RootScreenProps<'Buddies'>['navigation']>();

  if (!isBackendConfigured || !loggedIn) {
    return (
      <Screen edgeTop={false}>
        <EmptyState
          icon="people-outline"
          title="Buddies need an account"
          message="Your buddy sees your streak through your FitBuddy account. Back up your plan with your email, then invite a friend."
        />
        {isBackendConfigured ? (
          <Button
            label="Back up your plan"
            icon="cloud-upload-outline"
            onPress={() => navigation.navigate('Account')}
          />
        ) : null}
      </Screen>
    );
  }
  return <Buddies />;
}

function Buddies() {
  const c = useColors();
  const profile = useAppStore(s => s.profile);
  const updateProfile = useAppStore(s => s.updateProfile);
  const nudges = useNudges(s => s.nudges);
  const [buddies, setBuddies] = useState<Buddy[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [myCode, setMyCode] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    fetchBuddies()
      .then(setBuddies)
      .catch(e => setLoadError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(load, [load]);

  // Opening this screen counts as seeing the nudges.
  useEffect(() => {
    if (nudges.length) dismissNudges();
  }, [nudges.length]);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      Alert.alert(
        'Couldn’t do that',
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      setBusy(false);
    }
  };

  const invite = () =>
    run(async () => {
      const newCode = myCode ?? (await createInvite(profile?.displayName));
      setMyCode(newCode);
      await shareOnWhatsApp(inviteMessage(newCode, profile?.displayName));
    });

  const join = () =>
    run(async () => {
      const buddyName = await acceptInvite(code);
      setCode('');
      Alert.alert(
        'You’re buddies! 🤝',
        `You and ${buddyName} can now see each other’s streaks.`,
      );
      load();
    });

  const nudge = (b: Buddy) =>
    run(async () => {
      await sendNudge(b.id, profile?.displayName);
      setBuddies(
        list =>
          list?.map(x => (x.id === b.id ? { ...x, nudgedToday: true } : x)) ??
          null,
      );
    });

  const confirmRemove = (b: Buddy) =>
    Alert.alert(
      `Remove ${b.name}?`,
      'You’ll stop seeing each other’s streaks.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              await removeBuddy(b.id);
              setBuddies(list => list?.filter(x => x.id !== b.id) ?? null);
            }),
        },
      ],
    );

  const evening = new Date().getHours() >= NUDGE_HOUR;
  const today = toISODate(new Date());

  // Me, from this phone's own logs, alongside buddies as the server reports them.
  const habitChecks = useAppStore(s => s.habitChecks);
  const workoutLog = useAppStore(s => s.workoutLog);
  const mealPlans = useAppStore(s => s.mealPlans);
  const weightLogs = useAppStore(s => s.weightLogs);
  const waterLogs = useAppStore(s => s.waterLogs);
  const me: Member = useMemo(
    () => ({
      id: 'me',
      name: profile?.displayName || 'You',
      isMe: true,
      activeDates: selectActiveDates({
        habitChecks,
        workoutLog,
        mealPlans,
        weightLogs,
        waterLogs,
      }),
      workoutDates: workoutLog
        .filter(w => w.status === 'done')
        .map(w => w.date),
    }),
    [
      profile?.displayName,
      habitChecks,
      workoutLog,
      mealPlans,
      weightLogs,
      waterLogs,
    ],
  );
  const members: Member[] = buddies?.length
    ? [
        me,
        ...buddies.map(b => ({
          id: b.id,
          name: b.name,
          isMe: false,
          activeDates: b.activeDates,
          workoutDates: b.workoutDates,
        })),
      ]
    : [];
  const board = weeklyBoard(members, today);
  const challenge = members.length ? challengeProgress(members, today) : null;

  return (
    <Screen edgeTop={false}>
      {!profile?.displayName ? (
        <Card tone="primarySoft" style={styles.gap}>
          <AppText variant="bodyStrong">What should buddies call you?</AppText>
          <Field
            label="Your name"
            value={name}
            onChangeText={setName}
            placeholder="e.g. Priya"
          />
          <Button
            label="Save name"
            compact
            disabled={!name.trim()}
            onPress={() =>
              updateProfile({ displayName: name.trim().slice(0, 40) })
            }
          />
        </Card>
      ) : null}

      {buddies === null && !loadError ? (
        <LoadingState label="Loading your buddies" />
      ) : null}
      {loadError ? (
        <Banner tone="caution" title="Couldn’t load your buddies">
          <View style={styles.gap}>
            <AppText variant="small">{loadError}</AppText>
            <Button
              label="Try again"
              variant="secondary"
              compact
              onPress={load}
            />
          </View>
        </Banner>
      ) : null}

      {challenge ? (
        <Card
          tone={challenge.complete ? 'primarySoft' : 'accentSoft'}
          style={styles.gap}
        >
          <AppText variant="overline" color="textMuted">
            This week’s team challenge
          </AppText>
          <AppText variant="heading">
            {challenge.complete ? '🎉 ' : ''}
            {challenge.challenge.title}
          </AppText>
          <AppText variant="small" color="textMuted">
            {challenge.challenge.description}
          </AppText>
          <ProgressBar value={challenge.team} color="accent" />
          {challenge.people.map(p => (
            <AppText
              key={p.id}
              variant="small"
              color={p.done ? 'primary' : 'text'}
            >
              {p.done ? '✓' : '·'} {p.isMe ? 'You' : p.name}: {p.value} of{' '}
              {challenge.challenge.target}
            </AppText>
          ))}
        </Card>
      ) : null}

      {board.length > 1 ? (
        <Card style={styles.gap}>
          <AppText variant="overline" color="textMuted">
            This week · from Monday
          </AppText>
          {board.map(r => (
            <View
              key={r.id}
              style={[
                styles.boardRow,
                r.isMe && { backgroundColor: c.primarySoft },
              ]}
              accessible
              accessibilityLabel={`${r.rank}. ${r.isMe ? 'You' : r.name}: ${
                r.workouts
              } workouts, ${r.activeDays} active days`}
            >
              <AppText variant="bodyStrong" style={styles.rank}>
                {r.rank === 1
                  ? '🥇'
                  : r.rank === 2
                  ? '🥈'
                  : r.rank === 3
                  ? '🥉'
                  : r.rank}
              </AppText>
              <AppText variant="body" style={styles.flex} numberOfLines={1}>
                {r.isMe ? 'You' : r.name}
              </AppText>
              <AppText variant="small" color="textMuted">
                {r.workouts} 🏋️ · {r.activeDays} days
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}

      {buddies?.length ? (
        <>
          <SectionHeader
            title="Your buddies"
            caption={
              evening
                ? 'Evening check: nudge anyone who hasn’t trained yet.'
                : 'Who has trained today?'
            }
          />
          {buddies.map(b => (
            <Card key={b.id} style={styles.gap}>
              <View style={styles.buddyHead}>
                <View
                  style={[styles.avatar, { backgroundColor: c.accentSoft }]}
                >
                  <AppText variant="heading" color="accent">
                    {b.name.charAt(0).toUpperCase()}
                  </AppText>
                </View>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{b.name}</AppText>
                  <AppText variant="caption" color="textMuted">
                    🔥 {b.streakDays} day streak
                    {b.lastWorkout && !b.workedOutToday
                      ? ` · last workout ${shortDate(b.lastWorkout)}`
                      : ''}
                  </AppText>
                  {sharedStreak(me.activeDates, b.activeDates, today) >= 2 ? (
                    <AppText variant="caption" color="primary">
                      🤝 {sharedStreak(me.activeDates, b.activeDates, today)}{' '}
                      days in a row together
                    </AppText>
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${b.name}`}
                  onPress={() => confirmRemove(b)}
                  hitSlop={10}
                >
                  <Ionicons
                    name="ellipsis-horizontal"
                    size={20}
                    color={c.textMuted}
                  />
                </Pressable>
              </View>
              <View
                style={[
                  styles.status,
                  {
                    backgroundColor: b.workedOutToday
                      ? c.primarySoft
                      : c.surfaceAlt,
                  },
                ]}
              >
                <Ionicons
                  name={b.workedOutToday ? 'checkmark-circle' : 'time-outline'}
                  size={18}
                  color={b.workedOutToday ? c.primary : c.textMuted}
                />
                <AppText
                  variant="small"
                  color={b.workedOutToday ? 'primary' : 'textMuted'}
                >
                  {b.workedOutToday ? 'Trained today' : 'Not trained yet today'}
                </AppText>
              </View>
              {!b.workedOutToday ? (
                <View style={styles.actions}>
                  <View style={styles.flex}>
                    <Button
                      label={b.nudgedToday ? 'Nudged ✓' : 'Nudge 👋'}
                      variant={
                        evening && !b.nudgedToday ? 'primary' : 'secondary'
                      }
                      compact
                      disabled={busy || b.nudgedToday}
                      onPress={() => nudge(b)}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      label="WhatsApp"
                      icon="logo-whatsapp"
                      variant="secondary"
                      compact
                      onPress={() => shareOnWhatsApp(whatsappNudge(b.name))}
                    />
                  </View>
                </View>
              ) : null}
            </Card>
          ))}
          <AppText variant="caption" color="textMuted">
            In-app nudges show up the next time your buddy opens FitBuddy.
            WhatsApp reaches them right away.
          </AppText>
        </>
      ) : buddies ? (
        <EmptyState
          icon="people-outline"
          title="Train together, stay consistent"
          message="People with a workout buddy skip fewer sessions. Invite a friend, roommate or sibling."
        />
      ) : null}

      <SectionHeader title="Add a buddy" />
      <Card style={styles.gap}>
        <AppText variant="bodyStrong">Invite a friend</AppText>
        <AppText variant="small" color="textMuted">
          We’ll make a code and open WhatsApp so you can send it. Buddies see
          only your name, your streak and whether you trained today. Never your
          meals or weight.
        </AppText>
        {myCode ? (
          <View style={[styles.code, { backgroundColor: c.surfaceAlt }]}>
            <AppText variant="metric" selectable>
              {myCode}
            </AppText>
          </View>
        ) : null}
        <Button
          label={myCode ? 'Send code again' : 'Invite on WhatsApp'}
          icon="logo-whatsapp"
          onPress={invite}
          disabled={busy}
        />
      </Card>
      <Card style={styles.gap}>
        <AppText variant="bodyStrong">Got a code?</AppText>
        <Field
          label="Buddy code"
          value={code}
          onChangeText={t =>
            setCode(
              t
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .slice(0, 6),
            )
          }
          placeholder="AB3CD7"
        />
        <Button
          label="Join"
          icon="people"
          onPress={join}
          disabled={busy || code.length !== 6}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: space.sm },
  buddyHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    padding: space.sm,
    borderRadius: radius.md,
  },
  actions: { flexDirection: 'row', gap: space.sm },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
  },
  rank: { width: 28 },
  code: {
    alignItems: 'center',
    paddingVertical: space.md,
    borderRadius: radius.md,
  },
});
