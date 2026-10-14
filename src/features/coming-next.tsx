import type { Ionicons } from '@react-native-vector-icons/ionicons/static';
import type { ComponentProps, ReactNode } from 'react';

import { AppText, Card, EmptyState, Screen } from '@/design';

interface ComingNextProps {
  title: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  headline: string;
  message: string;
  children?: ReactNode;
}

/** Placeholder for tabs scheduled in upcoming milestones. Still shows useful content where possible. */
export function ComingNext({ title, icon, headline, message, children }: ComingNextProps) {
  return (
    <Screen>
      <AppText variant="title">{title}</AppText>
      {children}
      <Card>
        <EmptyState icon={icon} title={headline} message={message} />
      </Card>
    </Screen>
  );
}
