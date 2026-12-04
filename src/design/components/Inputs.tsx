import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useColors } from '../theme';
import { HIT_TARGET, fonts, radius, space } from '../tokens';
import { AppText } from './AppText';

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  unit?: string;
  placeholder?: string;
  error?: string;
  numeric?: boolean;
  /** An email address or a password: right keyboard, no auto-capitalising, autofill hints. */
  kind?: 'email' | 'password' | 'new-password';
  helper?: string;
}

const KIND_PROPS = {
  email: { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'emailAddress' },
  password: { secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, autoComplete: 'current-password', textContentType: 'password' },
  'new-password': { secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, autoComplete: 'new-password', textContentType: 'newPassword' },
} as const;

export function Field({ label, value, onChangeText, unit, placeholder, error, numeric, kind, helper }: FieldProps) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <AppText variant="small" color="textMuted" nativeID={`${label}-label`}>
        {label}
      </AppText>
      <View style={[styles.inputRow, { backgroundColor: c.surface, borderColor: error ? c.danger : c.border }]}>
        <TextInput
          accessibilityLabel={label}
          accessibilityLabelledBy={`${label}-label`}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={c.textMuted}
          keyboardType={numeric ? 'decimal-pad' : 'default'}
          {...(kind ? KIND_PROPS[kind] : null)}
          maxFontSizeMultiplier={1.6}
          style={[styles.input, { color: c.text }]}
        />
        {unit ? (
          <AppText variant="small" color="textMuted">
            {unit}
          </AppText>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="caption" color="textMuted">
          {helper}
        </AppText>
      ) : null}
    </View>
  );
}

interface StepperProps {
  label: string;
  value: string;
  onDecrement: () => void;
  onIncrement: () => void;
}

/** A − value + control. Used for times and counts to avoid fiddly native pickers. */
export function Stepper({ label, value, onDecrement, onIncrement }: StepperProps) {
  const c = useColors();
  const btn = (icon: 'remove' | 'add', onPress: () => void, a11y: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${a11y} ${label}`}
      onPress={onPress}
      style={({ pressed }) => [styles.stepBtn, { backgroundColor: c.surfaceAlt, opacity: pressed ? 0.7 : 1 }]}>
      <Ionicons name={icon} size={20} color={c.text} />
    </Pressable>
  );
  return (
    <View style={[styles.stepper, { backgroundColor: c.surface, borderColor: c.border }]}>
      <AppText variant="bodyStrong" style={styles.stepLabel}>
        {label}
      </AppText>
      {btn('remove', onDecrement, 'Decrease')}
      <AppText variant="heading" style={styles.stepValue} accessibilityLiveRegion="polite">
        {value}
      </AppText>
      {btn('add', onIncrement, 'Increase')}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs, flex: 1 },
  inputRow: {
    minHeight: HIT_TARGET + 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    gap: space.sm,
  },
  input: { flex: 1, fontFamily: fonts.bodySemibold, fontSize: 18, paddingVertical: space.md },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    paddingLeft: space.lg,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  stepLabel: { flex: 1 },
  stepBtn: { width: HIT_TARGET - 4, height: HIT_TARGET - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 64, textAlign: 'center' },
});
