import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { StyleSheet, View } from 'react-native';

import { AppText, Chip, ChoiceGrid, ChoiceTile, radius, space, useColors } from '@/design';
import { PROGRAM_LIST, PROGRAMS, type ProgramKey } from '@/domain/program';

export interface ProgramChoice {
  key: ProgramKey;
  weeks: number;
}

interface Props {
  value?: ProgramChoice;
  onChange: (choice: ProgramChoice) => void;
}

/** Programs as a bento grid; the chosen one's length options and what to expect show underneath. */
export function ProgramPicker({ value, onChange }: Props) {
  const c = useColors();
  const chosen = value ? PROGRAMS[value.key] : undefined;
  return (
    <View style={styles.stack}>
      <ChoiceGrid>
        {PROGRAM_LIST.map((p) => (
          <ChoiceTile
            key={p.key}
            icon={p.icon}
            title={p.title}
            description={p.tagline}
            selected={value?.key === p.key}
            onPress={() => onChange({ key: p.key, weeks: value?.key === p.key ? value.weeks : p.defaultWeeks })}
          />
        ))}
      </ChoiceGrid>
      {chosen && value ? (
        <View style={[styles.details, { backgroundColor: c.primarySoft, borderColor: c.primary }]}>
          <AppText variant="overline" color="primary">
            {chosen.title} · program length
          </AppText>
          <View style={styles.wrap}>
            {chosen.weekOptions.map((w) => (
              <Chip key={w} role="radio" label={`${w} weeks`} selected={value.weeks === w} onPress={() => onChange({ key: chosen.key, weeks: w })} />
            ))}
          </View>
          <Detail icon="flag-outline" text={chosen.expectation} />
          <Detail icon="bulb-outline" text={chosen.howItWorks} />
        </View>
      ) : null}
    </View>
  );
}

function Detail({ icon, text }: { icon: 'flag-outline' | 'bulb-outline'; text: string }) {
  const c = useColors();
  return (
    <View style={styles.detail}>
      <Ionicons name={icon} size={16} color={c.primary} style={styles.detailIcon} />
      <AppText variant="small" style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

export const programTitle = (key: ProgramKey) => PROGRAMS[key].title;

const styles = StyleSheet.create({
  stack: { gap: space.md },
  details: { gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1.5 },
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  detail: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  detailIcon: { marginTop: 2 },
});
