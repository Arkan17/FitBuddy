import { ScrollView, StyleSheet } from 'react-native';

import { Chip, space } from '@/design';
import { addDays, type ISODate } from '@/domain/streaks';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Today", "Yesterday", then "Mon 20". */
export function dayLabel(date: ISODate, today: ISODate): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d}`;
}

interface Props {
  value: ISODate;
  today: ISODate;
  onChange: (date: ISODate) => void;
  /** How many days back can be picked, today included. */
  days?: number;
}

/** A row of recent days, newest first, for logging or fixing an earlier day. */
export function DayPicker({ value, today, onChange, days = 7 }: Props) {
  const dates = Array.from({ length: days }, (_, i) => addDays(today, -i));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityLabel="Choose a day">
      {dates.map((d) => (
        <Chip key={d} label={dayLabel(d, today)} selected={d === value} role="radio" onPress={() => onChange(d)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.xs, paddingVertical: space.xxs },
});
