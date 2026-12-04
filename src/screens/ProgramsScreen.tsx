import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Banner, Button, Screen, space } from '@/design';
import { PROGRAMS, programProgress } from '@/domain/program';
import { toISODate } from '@/domain/streaks';
import { ProgramCard } from '@/features/program/ProgramCard';
import {
  ProgramPicker,
  type ProgramChoice,
} from '@/features/program/ProgramPicker';
import type { RootScreenProps } from '@/navigation/types';
import { useAppStore } from '@/store/app-store';

/** Pick or switch programs. Starting one resets the day count to today. */
export function ProgramsScreen() {
  const navigation = useNavigation<RootScreenProps<'Programs'>['navigation']>();
  const current = useAppStore(s => s.profile?.program);
  const startProgram = useAppStore(s => s.startProgram);
  const [choice, setChoice] = useState<ProgramChoice | undefined>(
    current ? { key: current.key, weeks: current.weeks } : undefined,
  );

  const progress = current
    ? programProgress(current, toISODate(new Date()))
    : null;
  const inProgress = progress && !progress.complete && progress.day > 1;
  const unchanged =
    !!current &&
    choice?.key === current.key &&
    choice.weeks === current.weeks &&
    !progress?.complete;

  const start = () => {
    if (!choice) return;
    startProgram(choice);
    navigation.goBack();
  };

  return (
    <Screen
      edgeTop={false}
      footer={
        <View style={styles.footer}>
          <Button
            label={
              choice
                ? `Start ${choice.weeks}-week ${PROGRAMS[
                    choice.key
                  ].title.toLowerCase()}`
                : 'Choose a program'
            }
            icon="flag-outline"
            disabled={!choice || unchanged}
            onPress={start}
          />
        </View>
      }
    >
      {current ? (
        <ProgramCard program={current} today={toISODate(new Date())} />
      ) : null}
      <AppText variant="body" color="textMuted">
        Your meals, calorie target and workout focus all follow the program you
        choose.
      </AppText>
      {inProgress ? (
        <Banner
          tone="caution"
          title={`You’re on day ${progress.day} of ${PROGRAMS[
            current!.key
          ].title.toLowerCase()}`}
        >
          Starting a different program begins again from day 1. Your logs and
          streak stay as they are.
        </Banner>
      ) : null}
      <ProgramPicker value={choice} onChange={setChoice} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space.sm },
});
