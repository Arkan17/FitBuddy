import { StyleSheet, View, useWindowDimensions } from 'react-native';

import {
  Bone,
  ButtonBone,
  CONTENT_MAX_WIDTH,
  ChipBone,
  Screen,
  Shimmer,
  Skeleton,
  TileBone,
  radius,
  space,
} from '@/design';

/**
 * Loading placeholders for each tab, built from the same boxes, paddings and line heights as the
 * real screen, so nothing jumps when the content arrives. Keep them in step with the screens.
 */

const Row = ({
  children,
  gap = space.md,
}: {
  children: React.ReactNode;
  gap?: number;
}) => <View style={[styles.row, { gap }]}>{children}</View>;

/** Two-column metric block, as on the Eaten today and Food summary tiles. */
function Metrics({ bars }: { bars?: boolean }) {
  return (
    <View style={styles.metrics}>
      {[0, 1].map(i => (
        <View key={i} style={styles.metric}>
          <Bone variant="metric" width="55%" />
          <Bone variant="caption" width="80%" />
          {bars ? <Shimmer height={8} rounded={radius.pill} /> : null}
        </View>
      ))}
    </View>
  );
}

function DayChips() {
  return (
    <View style={styles.chips}>
      {[64, 92, 72, 72, 72, 72].map((w, i) => (
        <ChipBone key={i} width={w} />
      ))}
    </View>
  );
}

export function TodaySkeleton() {
  const { width } = useWindowDimensions();
  const railTile = Math.round(
    Math.min(width - space.lg * 2, CONTENT_MAX_WIDTH) * 0.44,
  );
  return (
    <Screen>
      <Skeleton>
        {/* Greeting, streak chip, avatar */}
        <Row>
          <View style={styles.flex}>
            <Bone variant="small" width="55%" />
            <Bone variant="title" width="80%" />
          </View>
          <Shimmer width={60} height={36} rounded={radius.pill} />
          <Shimmer width={44} height={44} rounded={22} />
        </Row>

        {/* Meal-now hero */}
        <TileBone
          tone="hero"
          rounded={radius.xl}
          padding={space.xl}
          gap={space.lg}
          minHeight={0}
          style={styles.noFlex}
        >
          <Row>
            <View style={styles.flex}>
              <Bone variant="overline" width="55%" />
            </View>
            <Shimmer width={40} height={40} rounded={20} />
          </Row>
          <View style={styles.gapXs}>
            <Bone variant="title" width="85%" />
            <Bone variant="small" width="95%" />
          </View>
          <View style={styles.plate}>
            {[0, 1, 2].map(i => (
              <Row key={i}>
                <Shimmer width={24} height={24} rounded={12} />
                <View style={styles.flex}>
                  <Bone variant="bodyStrong" width="70%" />
                  <Bone variant="caption" width="50%" />
                </View>
                <Shimmer width={68} height={30} rounded={radius.pill} />
              </Row>
            ))}
          </View>
          <View style={styles.gapSm}>
            <Shimmer height={52} rounded={radius.pill} />
            <Shimmer height={48} rounded={radius.pill} />
          </View>
          <Bone variant="caption" width="90%" />
        </TileBone>

        {/* Eaten today */}
        <TileBone tone="hero" style={styles.noFlex}>
          <Bone variant="overline" width="35%" />
          <Metrics bars />
        </TileBone>

        {/* Today's movement */}
        <TileBone style={styles.noFlex}>
          <Bone variant="overline" width="45%" />
          <Bone variant="heading" width="75%" />
          <Bone variant="small" width="60%" />
          <View style={[styles.row, styles.gapSm, styles.actions]}>
            <View style={styles.flex}>
              <ButtonBone compact />
            </View>
            <View style={styles.flex}>
              <ButtonBone compact />
            </View>
          </View>
        </TileBone>

        {/* Your day + swipeable rail */}
        <View style={styles.section}>
          <Bone variant="heading" width="30%" />
          <Bone variant="small" width="28%" />
        </View>
        <View style={styles.rail}>
          {[0, 1, 2].map(i => (
            <View key={i} style={{ width: railTile }}>
              <TileBone>
                <Bone variant="overline" width="50%" />
                <Bone variant="metric" width="40%" />
                <Bone variant="small" width="70%" />
                <View style={[styles.row, styles.gapSm, styles.pushDown]}>
                  <Shimmer
                    height={36}
                    rounded={radius.pill}
                    style={styles.flex}
                  />
                  <Shimmer
                    height={36}
                    rounded={radius.pill}
                    style={styles.flex}
                  />
                </View>
              </TileBone>
            </View>
          ))}
        </View>
      </Skeleton>
    </Screen>
  );
}

/** One meal card from the food plan: header, then item rows. */
function SlotCardBone({ items }: { items: number }) {
  return (
    <TileBone padding={0} gap={0} minHeight={0} style={styles.noFlex}>
      <View style={styles.slotHeader}>
        <Shimmer width={18} height={18} rounded={9} />
        <View style={styles.flex}>
          <Bone variant="bodyStrong" width="35%" />
        </View>
        <Bone variant="caption" width={52} />
      </View>
      {Array.from({ length: items }, (_, i) => (
        <View key={i} style={styles.slotItem}>
          <Shimmer width={24} height={24} rounded={12} />
          <View style={styles.flex}>
            <Bone variant="bodyStrong" width="65%" />
            <Bone variant="caption" width="45%" />
          </View>
          <Shimmer width={84} height={34} rounded={radius.pill} />
        </View>
      ))}
    </TileBone>
  );
}

function NavTileBone({ tone }: { tone?: 'surface' | 'accentSoft' }) {
  return (
    <TileBone tone={tone}>
      <Bone variant="overline" width="55%" />
      <Bone variant="heading" width="75%" />
      <Bone variant="caption" width="90%" />
      <Bone variant="caption" width="50%" />
    </TileBone>
  );
}

export function FoodSkeleton() {
  return (
    <Screen>
      <Skeleton>
        <Row>
          <View style={styles.flex}>
            <Bone variant="title" width="35%" />
          </View>
          <ButtonBone compact width={124} />
        </Row>
        <DayChips />
        <TileBone tone="hero" style={styles.noFlex}>
          <Bone variant="overline" width="35%" />
          <Metrics />
          <Shimmer height={8} rounded={radius.pill} />
          <Bone variant="caption" width="45%" />
        </TileBone>
        <Row>
          <NavTileBone />
          <NavTileBone />
        </Row>
        <Row>
          <NavTileBone />
          <NavTileBone />
        </Row>
        <SlotCardBone items={3} />
        <SlotCardBone items={2} />
      </Skeleton>
    </Screen>
  );
}

export function TrainSkeleton() {
  return (
    <Screen>
      <Skeleton>
        <Bone variant="title" width="30%" />
        <Row>
          <TileBone>
            <Bone variant="overline" width="45%" />
            <Bone variant="heading" width="50%" />
            <Bone variant="caption" width="85%" />
          </TileBone>
          <TileBone>
            <Bone variant="overline" width="60%" />
            <View style={styles.week}>
              {Array.from({ length: 7 }, (_, i) => (
                <View key={i} style={styles.weekDay}>
                  <Shimmer width={14} height={14} rounded={7} />
                  <Shimmer width={8} height={10} rounded={2} />
                </View>
              ))}
            </View>
            <Bone variant="caption" width="90%" />
          </TileBone>
        </Row>
        <TileBone tone="hero" style={styles.noFlex}>
          <Bone variant="overline" width="25%" />
          <Bone variant="title" width="75%" />
          <Bone variant="small" width="90%" />
          <View style={[styles.row, styles.gapSm, styles.actions]}>
            <View style={styles.flex}>
              <ButtonBone />
            </View>
            <ButtonBone width={108} />
          </View>
        </TileBone>
        <TileBone padding={0} gap={0} minHeight={0} style={styles.noFlex}>
          {[0, 1, 2, 3].map(i => (
            <View key={i} style={styles.exerciseRow}>
              <Shimmer width={88} height={66} rounded={radius.md} />
              <View style={[styles.flex, styles.gapXxs]}>
                <Bone variant="bodyStrong" width="70%" />
                <Bone variant="caption" width="45%" />
              </View>
            </View>
          ))}
        </TileBone>
      </Skeleton>
    </Screen>
  );
}

export function HabitsSkeleton() {
  return (
    <Screen>
      <Skeleton>
        <Row>
          <View style={styles.flex}>
            <Bone variant="title" width="80%" />
          </View>
          <Shimmer width={76} height={24} rounded={radius.pill} />
        </Row>
        <Row>
          <View style={[styles.flex, styles.clip]}>
            <DayChips />
          </View>
          <Shimmer width={40} height={40} rounded={20} />
        </Row>
        <View style={styles.grid}>
          {Array.from({ length: 5 }, (_, i) => (
            <TileBone
              key={i}
              minHeight={128}
              gap={space.xs}
              style={styles.habitTile}
            >
              <Shimmer width={24} height={24} rounded={12} />
              <Bone variant="bodyStrong" width="85%" />
              <Bone variant="bodyStrong" width="55%" />
              <Bone variant="caption" width="75%" />
            </TileBone>
          ))}
        </View>
        <Row>
          {(['primarySoft', 'accentSoft'] as const).map(tone => (
            <TileBone key={tone} tone={tone}>
              <Bone variant="overline" width="40%" />
              <Bone variant="metric" width="45%" />
              <View style={[styles.row, styles.gapSm, styles.pushDown]}>
                <Shimmer
                  height={36}
                  rounded={radius.pill}
                  style={styles.flex}
                />
                <Shimmer
                  height={36}
                  rounded={radius.pill}
                  style={styles.flex}
                />
              </View>
            </TileBone>
          ))}
        </Row>
        <TileBone style={styles.noFlex}>
          <Bone variant="overline" width="25%" />
          <Row>
            <View style={styles.flex}>
              <Bone variant="metric" width="55%" />
              <Bone variant="caption" width="80%" />
            </View>
            <Shimmer width={76} height={44} rounded={radius.md} />
            <ButtonBone compact width={72} />
          </Row>
          <Shimmer height={80} rounded={radius.md} />
        </TileBone>
      </Skeleton>
    </Screen>
  );
}

/** Tones of the coach's eight question cards, in order. */
const COACH_TONES = [
  'primarySoft',
  'accentSoft',
  'surface',
  'surface',
  'surface',
  'surface',
  'surface',
  'surface',
] as const;

export function CoachSkeleton() {
  return (
    <Screen>
      <Skeleton>
        <Row>
          <View style={styles.flex}>
            <Bone variant="title" width="40%" />
            <Bone variant="caption" width="60%" />
          </View>
          <Shimmer width={96} height={30} rounded={radius.pill} />
        </Row>
        <TileBone tone="primarySoft" style={styles.noFlex}>
          <Bone variant="overline" width="25%" />
          <Bone variant="heading" width="85%" />
          <Bone variant="small" width="95%" />
          <Bone variant="small" width="60%" />
        </TileBone>
        {[0, 2, 4, 6].map(start => (
          <Row key={start}>
            {COACH_TONES.slice(start, start + 2).map((tone, i) => (
              <TileBone key={i} tone={tone}>
                <Shimmer width={36} height={36} rounded={18} />
                <Bone variant="bodyStrong" width="90%" />
                <Bone variant="bodyStrong" width="55%" />
              </TileBone>
            ))}
          </Row>
        ))}
        <TileBone style={styles.noFlex}>
          <Bone variant="overline" width="35%" />
          <Row gap={space.sm}>
            <Shimmer height={44} rounded={radius.pill} style={styles.flex} />
            <Shimmer width={44} height={44} rounded={22} />
          </Row>
          <View style={styles.chips}>
            {[150, 130, 160].map((w, i) => (
              <Shimmer key={i} width={w} height={30} rounded={radius.pill} />
            ))}
          </View>
        </TileBone>
      </Skeleton>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  noFlex: { flex: 0 },
  clip: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  gapXxs: { gap: space.xxs },
  gapXs: { gap: space.xs },
  gapSm: { gap: space.sm },
  actions: { marginTop: space.xs },
  pushDown: { marginTop: 'auto' },
  metrics: { flexDirection: 'row', gap: space.lg },
  metric: { flex: 1, gap: space.xs },
  plate: {
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  section: { gap: space.xxs, marginTop: space.sm },
  rail: {
    flexDirection: 'row',
    gap: space.md,
    marginHorizontal: -space.lg,
    paddingHorizontal: space.lg,
    overflow: 'hidden',
  },
  chips: {
    flexDirection: 'row',
    gap: space.xs,
    paddingVertical: space.xxs,
    overflow: 'hidden',
  },
  slotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  slotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: 2 },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  habitTile: { flex: 0, width: '47.5%', flexGrow: 1 },
});
