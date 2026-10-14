import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { Share, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ProgressBar, Sheet, radius, space, useColors } from '@/design';
import type { Profile } from '@/domain/profile';
import { addDays, toISODate, type ISODate } from '@/domain/streaks';
import { useAppStore } from '@/store/app-store';

interface Props {
  visible: boolean;
  profile: Profile;
  streakDays: number;
  onClose: () => void;
}

export function WeeklyReportSheet({ visible, profile, streakDays, onClose }: Props) {
  const c = useColors();
  const workoutLog = useAppStore((s) => s.workoutLog);
  const waterLogs = useAppStore((s) => s.waterLogs);
  const mealPlans = useAppStore((s) => s.mealPlans);

  // Only the last 7 days, ending today.
  const today = toISODate(new Date());
  const weekStart = addDays(today, -6);
  const inWeek = (date: ISODate) => date >= weekStart && date <= today;

  const workoutsDone = workoutLog.filter((w) => w.status === 'done' && inWeek(w.date)).length;
  const mealsCount = Object.entries(mealPlans)
    .filter(([date]) => inWeek(date))
    .flatMap(([, items]) => items)
    .filter((i) => i.status === 'eaten').length;
  const totalWater = Object.entries(waterLogs)
    .filter(([date]) => inWeek(date))
    .reduce((sum, [, count]) => sum + count, 0);

  // Compute gamer level
  const xp = workoutsDone * 100 + streakDays * 30 + mealsCount * 10;
  const level = Math.max(1, Math.floor(xp / 250) + 1);
  const nextLevelXp = level * 250;
  const currentLevelProgress = (xp % 250) / 250;

  const levelTitles: Record<number, string> = {
    1: 'Rookie Lifter 🥉',
    2: 'Desi Lifter 🥈',
    3: 'Iron Saathi 🥇',
    4: 'Fitness Warrior ⚔️',
    5: 'FitBuddy Beast 👑',
  };
  const title = levelTitles[Math.min(5, level)] ?? 'FitBuddy Beast 👑';

  const handleShareStory = async () => {
    const text =
      `🏆 *FitBuddy Weekly Fitness Report*\n\n` +
      `🔥 *Streak:* ${streakDays} Days Consistent\n` +
      `🏋️‍♂️ *Workouts Done:* ${workoutsDone} Sessions\n` +
      `🥗 *Home Meals Logged:* ${mealsCount} Meals\n` +
      `💧 *Hydration:* ${totalWater} Glasses Logged\n` +
      `🎖️ *Status:* Level ${level} ${title}\n\n` +
      `Built with home food & zero supplements.\n` +
      `_Designed & Developed by Arkan Malik_ 🏋️‍♂️`;

    await Share.share({ message: text });
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Weekly Performance Card"
      subtitle="Share your discipline and consistency with friends.">
      {/* Visual Report Card */}
      <Card tone="primarySoft" style={styles.card}>
        <View style={styles.cardTop}>
          <View style={[styles.avatar, { backgroundColor: c.accent }]}>
            <Ionicons name="trophy" size={28} color={c.hero} />
          </View>
          <View style={styles.flex}>
            <AppText variant="overline" color="accent">
              Level {level} {title}
            </AppText>
            <AppText variant="title">
              {profile.displayName || 'FitBuddy User'}
            </AppText>
          </View>
        </View>

        <View style={styles.xpRow}>
          <View style={styles.flex}>
            <AppText variant="caption" color="textMuted">
              Level Progress ({xp} / {nextLevelXp} XP)
            </AppText>
            <ProgressBar value={currentLevelProgress} />
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.grid}>
          <View style={[styles.gridItem, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Ionicons name="flame" size={22} color={c.danger} />
            <AppText variant="title">{streakDays}</AppText>
            <AppText variant="caption" color="textMuted">Day Streak</AppText>
          </View>
          <View style={[styles.gridItem, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Ionicons name="barbell" size={22} color={c.primary} />
            <AppText variant="title">{workoutsDone}</AppText>
            <AppText variant="caption" color="textMuted">Workouts</AppText>
          </View>
          <View style={[styles.gridItem, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Ionicons name="restaurant" size={22} color={c.accent} />
            <AppText variant="title">{mealsCount}</AppText>
            <AppText variant="caption" color="textMuted">Meals Eaten</AppText>
          </View>
          <View style={[styles.gridItem, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Ionicons name="water" size={22} color={c.primary} />
            <AppText variant="title">{totalWater}</AppText>
            <AppText variant="caption" color="textMuted">Glasses Water</AppText>
          </View>
        </View>

        {/* Badges unlocked */}
        <View style={styles.badgesRow}>
          <View style={[styles.badge, { backgroundColor: c.surfaceAlt }]}>
            <Ionicons name="shield-checkmark" size={14} color={c.primary} />
            <AppText variant="caption">Home Food Hero</AppText>
          </View>
          <View style={[styles.badge, { backgroundColor: c.surfaceAlt }]}>
            <Ionicons name="flash" size={14} color={c.accent} />
            <AppText variant="caption">Consistent Grinder</AppText>
          </View>
        </View>

        <View style={[styles.watermark, { borderTopColor: c.border }]}>
          <AppText variant="caption" color="textMuted" align="center">
            Designed & Developed by <AppText variant="caption" color="primary">Arkan Malik</AppText>
          </AppText>
        </View>
      </Card>

      <Button
        label="Share to WhatsApp / Instagram Story"
        icon="share-social"
        onPress={handleShareStory}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: space.md, padding: space.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  xpRow: { marginVertical: space.xxs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  gridItem: { width: '48%', padding: space.md, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', gap: space.xxs },
  badgesRow: { flexDirection: 'row', gap: space.sm, justifyContent: 'center', marginTop: space.xs },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill },
  watermark: { paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
