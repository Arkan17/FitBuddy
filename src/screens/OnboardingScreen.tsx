import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Banner,
  Button,
  ProgressBar,
  Screen,
  space,
  useColors,
} from '@/design';
import {
  DRAFT_DEFAULTS,
  STEPS,
  STEP_NAMES,
  validateStep,
  type StepKey,
} from '@/features/onboarding/flow';
import {
  BasicsStep,
  FocusStep,
  FoodStep,
  GoalStep,
  ProgramStep,
  SafetyStep,
  ScheduleStep,
  SummaryStep,
  TrainingStep,
  type StepProps,
} from '@/features/onboarding/steps';
import { useAppStore } from '@/store/app-store';

const STEP_COMPONENTS: Record<StepKey, (p: StepProps) => React.ReactNode> = {
  basics: BasicsStep,
  program: ProgramStep,
  goal: GoalStep,
  focus: FocusStep,
  training: TrainingStep,
  food: FoodStep,
  schedule: ScheduleStep,
  safety: SafetyStep,
  summary: SummaryStep,
};

export function OnboardingScreen() {
  const c = useColors();
  const draft = useAppStore(s => s.draft);
  const updateDraft = useAppStore(s => s.updateDraft);
  const completeOnboarding = useAppStore(s => s.completeOnboarding);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const direction = useRef(1);
  const enter = useRef(new Animated.Value(1)).current;

  // Each step slides in from the side it was navigated towards.
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [index, enter]);

  // Fill defaults once so steps start pre-filled; keep anything already answered.
  useEffect(() => {
    updateDraft({ ...DRAFT_DEFAULTS, ...useAppStore.getState().draft });
  }, [updateDraft]);

  const step = STEPS[index];
  const update = (patch: StepProps['draft']) => {
    setError(null);
    updateDraft(patch);
  };
  const goBack = () => {
    setError(null);
    direction.current = -1;
    setIndex(i => Math.max(0, i - 1));
  };
  const next = () => {
    const problem = validateStep(step, draft);
    if (problem) return setError(problem);
    if (step === 'summary') {
      const result = completeOnboarding();
      // On success the root stack swaps to the tabs on its own.
      if (!result.ok) setError(result.error);
      return;
    }
    direction.current = 1;
    setIndex(i => i + 1);
  };

  const StepComponent = STEP_COMPONENTS[step];
  const progress = (index + 1) / STEPS.length;
  const slide = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [direction.current * 40, 0],
  });

  return (
    <Screen
      key={step}
      footer={
        <View style={styles.footer}>
          {error ? <Banner tone="caution" title={error} /> : null}
          <Button
            label={step === 'summary' ? 'Start my plan' : 'Continue'}
            icon="arrow-forward"
            onPress={next}
          />
        </View>
      }
    >
      <View style={styles.header}>
        {index > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={goBack}
            hitSlop={12}
            style={styles.back}
          >
            <Ionicons name="chevron-back" size={24} color={c.text} />
          </Pressable>
        ) : null}
        <View style={styles.flex}>
          <ProgressBar value={progress} />
        </View>
        <AppText variant="caption" color="textMuted">
          {index + 1} of {STEPS.length}
        </AppText>
      </View>
      <AppText variant="overline" color="primary">
        {STEP_NAMES[step]}
        {index === 0 ? ' · takes about 2 minutes' : ''}
      </AppText>
      <Animated.View
        style={[
          styles.body,
          { opacity: enter, transform: [{ translateX: slide }] },
        ]}
      >
        <StepComponent draft={draft} update={update} />
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  back: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -space.sm,
  },
  flex: { flex: 1 },
  footer: { gap: space.sm },
  body: { gap: space.lg },
});
