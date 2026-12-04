import { AppText, type TileIconName } from '@/design';

/** The coach's question cards: their labels (English and Hinglish), tone and the topics they answer. */

export type CardId =
  | 'eat_now'
  | 'protein'
  | 'missed'
  | 'stuck'
  | 'days'
  | 'outside'
  | 'fasting'
  | 'recover';

export const CARDS: {
  id: CardId;
  icon: TileIconName;
  en: string;
  hi: string;
  tone: 'surface' | 'primarySoft' | 'accentSoft';
}[] = [
  {
    id: 'eat_now',
    icon: 'restaurant',
    en: 'What should I eat now?',
    hi: 'Abhi kya khaun?',
    tone: 'primarySoft',
  },
  {
    id: 'protein',
    icon: 'nutrition',
    en: 'Fix my protein',
    hi: 'Protein kaise badhaun?',
    tone: 'accentSoft',
  },
  {
    id: 'missed',
    icon: 'barbell',
    en: 'Missed my workout',
    hi: 'Workout miss ho gaya',
    tone: 'surface',
  },
  {
    id: 'stuck',
    icon: 'trending-down',
    en: 'Weight not moving',
    hi: 'Weight kam nahi ho raha',
    tone: 'surface',
  },
  {
    id: 'days',
    icon: 'calendar',
    en: 'Change workout days',
    hi: 'Workout ke din badlo',
    tone: 'surface',
  },
  {
    id: 'outside',
    icon: 'gift',
    en: 'Shaadi, eating out & sweets',
    hi: 'Shaadi, bahar ka khana, mithai',
    tone: 'surface',
  },
  {
    id: 'fasting',
    icon: 'moon',
    en: 'Vrat & roza',
    hi: 'Vrat aur roza',
    tone: 'surface',
  },
  {
    id: 'recover',
    icon: 'bed',
    en: 'Sore, sleep & water',
    hi: 'Dard, neend aur paani',
    tone: 'surface',
  },
];

/** Cards with more than one topic show tabs inside their sheet. */
export const CARD_TOPICS: Partial<
  Record<CardId, { topic: string; en: string; hi: string }[]>
> = {
  outside: [
    { topic: 'festival', en: 'Shaadi & festivals', hi: 'Shaadi/tyohaar' },
    { topic: 'outside_food', en: 'Eating out', hi: 'Bahar ka khana' },
    { topic: 'sweets', en: 'Sweets', hi: 'Mithai' },
  ],
  recover: [
    { topic: 'sore', en: 'Sore', hi: 'Dard' },
    { topic: 'sleep', en: 'Sleep', hi: 'Neend' },
    { topic: 'water', en: 'Water', hi: 'Paani' },
  ],
  missed: [
    { topic: 'missed_workout', en: 'What now', hi: 'Ab kya' },
    { topic: 'no_time', en: '10-min version', hi: '10 min wala' },
  ],
};

export const SINGLE_TOPIC: Record<CardId, string> = {
  eat_now: 'what_to_eat',
  protein: 'protein',
  missed: 'missed_workout',
  stuck: 'plateau',
  days: 'schedule',
  outside: 'festival',
  fasting: 'fasting',
  recover: 'sore',
};

/** Renders **bold** spans inside a coach message. */
export function RichText({
  text,
  color = 'text',
}: {
  text: string;
  color?: 'onPrimary' | 'text';
}) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <AppText variant="body" color={color}>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <AppText key={i} variant="bodyStrong" color={color}>
            {p.slice(2, -2)}
          </AppText>
        ) : (
          p
        ),
      )}
    </AppText>
  );
}
