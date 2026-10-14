import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useColors } from '../theme';
import { HIT_TARGET, radius, space } from '../tokens';
import { AppText } from './AppText';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** 'radio' for single choice groups, 'checkbox' for multi-select. */
  role?: 'radio' | 'checkbox';
}

export function Chip({ label, selected, onPress, role = 'checkbox' }: ChipProps) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? c.primary : c.surface,
          borderColor: selected ? c.primary : c.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      {selected ? <Ionicons name="checkmark" size={16} color={c.onPrimary} /> : null}
      <AppText variant="small" color={selected ? 'onPrimary' : 'text'}>
        {label}
      </AppText>
    </Pressable>
  );
}

interface ChoiceCardProps {
  title: string;
  description?: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
  role?: 'radio' | 'checkbox';
}

/** Large tappable option used for single-choice onboarding questions. */
export function ChoiceCard({ title, description, icon, selected, onPress, role = 'radio' }: ChoiceCardProps) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={description ? `${title}. ${description}` : title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: selected ? c.primarySoft : c.surface,
          borderColor: selected ? c.primary : c.border,
          opacity: pressed ? 0.9 : 1,
        },
      ]}>
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: selected ? c.primary : c.surfaceAlt }]}>
          <Ionicons name={icon} size={20} color={selected ? c.onPrimary : c.text} />
        </View>
      ) : null}
      <View style={styles.choiceText}>
        <AppText variant="bodyStrong">{title}</AppText>
        {description ? (
          <AppText variant="small" color="textMuted">
            {description}
          </AppText>
        ) : null}
      </View>
      <Ionicons
        name={selected ? (role === 'radio' ? 'radio-button-on' : 'checkbox') : role === 'radio' ? 'radio-button-off' : 'square-outline'}
        size={22}
        color={selected ? c.primary : c.textMuted}
      />
    </Pressable>
  );
}

const GridColumns = createContext(2);

/** Lays out ChoiceTiles in a bento grid of 2 (default) or 3 columns. */
export function ChoiceGrid({ children, columns = 2 }: { children: ReactNode; columns?: 2 | 3 }) {
  return (
    <GridColumns.Provider value={columns}>
      <View style={styles.grid}>{children}</View>
    </GridColumns.Provider>
  );
}

/** A square-ish option for bento grids: icon, title, a short description, and a check badge. */
export function ChoiceTile({ title, description, icon, selected, onPress, role = 'radio' }: ChoiceCardProps) {
  const c = useColors();
  const columns = useContext(GridColumns);
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={description ? `${title}. ${description}` : title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        columns === 3 ? styles.tile3 : styles.tile2,
        {
          backgroundColor: selected ? c.primarySoft : c.surface,
          borderColor: selected ? c.primary : c.border,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}>
      <View style={styles.tileTop}>
        {icon ? (
          <View style={[styles.iconWrap, { backgroundColor: selected ? c.primary : c.surfaceAlt }]}>
            <Ionicons name={icon} size={20} color={selected ? c.onPrimary : c.text} />
          </View>
        ) : (
          <View />
        )}
        <Ionicons
          name={selected ? 'checkmark-circle' : role === 'radio' ? 'ellipse-outline' : 'square-outline'}
          size={20}
          color={selected ? c.primary : c.border}
        />
      </View>
      <AppText variant="bodyStrong" numberOfLines={2}>
        {title}
      </AppText>
      {description ? (
        <AppText variant="caption" color="textMuted" numberOfLines={3}>
          {description}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { flexGrow: 1, minHeight: 104, padding: space.md, gap: space.xs, borderRadius: radius.lg, borderWidth: 1.5 },
  tile2: { flexBasis: '45%' },
  tile3: { flexBasis: '30%' },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: space.xxs },
  chip: {
    minHeight: HIT_TARGET - 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  choice: {
    minHeight: HIT_TARGET + 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  iconWrap: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  choiceText: { flex: 1, gap: space.xxs },
});
