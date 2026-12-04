import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, radius, Screen, space, Tile, useColors } from '@/design';
import { PRO_FEATURES, type ProFeature } from '@/domain/premium';
import { useNavigation } from '@/navigation/nav';

import { useIsPro } from './use-premium';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** A friendly "this is a Pro feature" card: what it does, and one button to see Pro. */
export function ProUpsell({ feature, compact }: { feature: ProFeature; compact?: boolean }) {
  const c = useColors();
  const navigation = useNavigation();
  const meta = PRO_FEATURES[feature];
  return (
    <Tile tone="accentSoft">
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: c.surface }]}>
          <Ionicons name={meta.icon as IconName} size={20} color={c.accent} />
        </View>
        <View style={styles.flex}>
          <AppText variant="overline" color="accent">
            FitBuddy Pro
          </AppText>
          <AppText variant="bodyStrong">{meta.title}</AppText>
          {!compact ? (
            <AppText variant="small" color="textMuted">
              {meta.text}
            </AppText>
          ) : null}
        </View>
      </View>
      <Button
        label="See FitBuddy Pro"
        icon="sparkles"
        variant="secondary"
        compact
        onPress={() => navigation.navigate('Premium', { feature })}
      />
    </Tile>
  );
}

/** Shows `children` to Pro users and a short explanation with an upgrade button to everyone else. */
export function ProGate({ feature, children }: { feature: ProFeature; children: ReactNode }) {
  const isPro = useIsPro();
  return isPro ? <>{children}</> : <ProUpsell feature={feature} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
});

/** A whole screen that is Pro-only: free users see the explanation instead. */
export function ProScreen({ feature, children }: { feature: ProFeature; children: ReactNode }) {
  const isPro = useIsPro();
  if (isPro) return <>{children}</>;
  return (
    <Screen>
      <ProUpsell feature={feature} />
    </Screen>
  );
}
