import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import type { MealSlot } from '@/catalog/types';
import {
  AppText,
  Banner,
  BentoRow,
  Button,
  Screen,
  Sheet,
  Stepper,
  Tile,
  TileHead,
  radius,
  space,
  useColors,
  useWarmup,
  type TileIconName,
} from '@/design';
import {
  answerCoachQuery,
  answerTopic,
  COMMON_PROMPTS,
  type CoachAnswer,
  type CoachProposal,
} from '@/domain/coach';
import type { MealPlanItem } from '@/domain/meal-plan';
import type { Profile } from '@/domain/profile';
import { useCoachContext } from '@/features/coach/use-coach-context';
import { FastingSheet } from '@/features/fasting/FastingSheet';
import { GuideTarget, ScreenGuide } from '@/features/guide/Guide';
import { CoachSkeleton } from '@/features/skeletons/ScreenSkeletons';
import { GUIDES } from '@/features/guide/steps';
import { AddFoodSheet } from '@/features/meals/AddFoodSheet';
import { SLOT_META } from '@/features/meals/MealChecklist';
import { CheckinSheet } from '@/features/today/CheckinSheet';
import { LogMealSheet, useMealClock } from '@/features/today/MealNow';
import { useToday } from '@/features/today/use-today';
import type { TabScreenProps } from '@/navigation/types';
import { newId } from '@/services/sync';
import { useAppStore } from '@/store/app-store';

/**
 * The coach as an action hub, not a chatbot: a "right now" nudge picked from today's data,
 * cards that answer a common question and then do something about it, and a free-text box
 * for anything else. Everything runs on the device; no AI service, no cost.
 */

export function CoachScreen() {
  const profile = useAppStore(s => s.profile);
  const warming = useWarmup('coach');
  if (!profile) return null;
  if (warming) {
    return <CoachSkeleton />;
  }
  return <Coach profile={profile} />;
}

type CardId =
  | 'eat_now'
  | 'protein'
  | 'missed'
  | 'stuck'
  | 'days'
  | 'outside'
  | 'fasting'
  | 'recover';

const CARDS: {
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
const CARD_TOPICS: Partial<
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

const SINGLE_TOPIC: Record<CardId, string> = {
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
function RichText({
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

const hourOf = (hhmm: string) => Number(hhmm.split(':')[0]);

function Coach({ profile }: { profile: Profile }) {
  const c = useColors();
  const navigation = useNavigation<TabScreenProps<'Coach'>['navigation']>();
  const { foodsByKey } = useCatalog();
  const now = useMealClock();
  const t = useToday(profile, now);
  const ctx = useCoachContext(profile);

  const updateProfile = useAppStore(s => s.updateProfile);
  const logWorkout = useAppStore(s => s.logWorkout);
  const logWater = useAppStore(s => s.logWater);
  const addCustomMealItem = useAppStore(s => s.addCustomMealItem);
  const water = useAppStore(s => s.waterLogs[t.today] ?? 0);

  const [hinglish, setHinglish] = useState(false);
  const [card, setCard] = useState<CardId | null>(null);
  const [tab, setTab] = useState(0);
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState<{
    q: string;
    answer: CoachAnswer;
    applied?: boolean;
  } | null>(null);
  const [days, setDays] = useState(profile.daysPerWeek);
  const [added, setAdded] = useState<string[]>([]);

  // Other sheets this screen opens. Only one modal can be up at a time, so cards hand off to them.
  const [logSlot, setLogSlot] = useState<MealSlot | null>(null);
  const [addSlot, setAddSlot] = useState<MealSlot | null>(null);
  const [showCheckin, setShowCheckin] = useState(false);
  const [showFasting, setShowFasting] = useState(false);

  const say = (en: string, hi: string) => (hinglish ? hi : en);
  const nowSlot: MealSlot =
    t.moment.kind === 'done' ? 'dinner' : t.moment.window.slot;
  const slotName = (slot: MealSlot) =>
    t.fasting?.rule.slotLabels?.[slot] ?? SLOT_META[slot].label;
  const hour = new Date().getHours();
  const workout = t.workout;

  const openCard = (id: CardId) => {
    setTab(0);
    setAdded([]);
    setDays(profile.daysPerWeek);
    setCard(id);
  };
  /** Closes the card, then opens another sheet once the first has slid away. */
  const handOff = (open: () => void) => {
    setCard(null);
    setTimeout(open, 350);
  };

  const ask = (text: string) => {
    const q = text.trim();
    if (!q) return;
    const answer = answerCoachQuery(q, profile, ctx);
    setAsked({ q, answer });
    setQuestion('');
  };

  const applyProposal = (proposal: CoachProposal) => {
    if (
      proposal.type === 'adjust_workout_days' &&
      typeof proposal.payload.daysPerWeek === 'number'
    ) {
      updateProfile({ daysPerWeek: proposal.payload.daysPerWeek });
    }
    setAsked(a => (a ? { ...a, applied: true } : a));
  };

  const addProteinFood = (foodKey: string) => {
    const food = foodsByKey[foodKey];
    if (!food) return;
    const position =
      t.meals.items
        .filter(i => i.slot === nowSlot)
        .reduce((m, i) => Math.max(m, i.position), 0) + 1;
    const item: MealPlanItem = {
      id: newId(),
      date: t.today,
      slot: nowSlot,
      position,
      foodKey,
      unitKey: food.units[0].key,
      quantity: 1,
      status: 'pending',
      updatedAt: new Date().toISOString(),
    };
    addCustomMealItem(t.today, item);
    setAdded(a => [...a, foodKey]);
  };

  // "Right now": the single most useful next step, from today's data.
  const trainingDue =
    workout.kind === 'training' &&
    !workout.doneToday &&
    hour >= hourOf(profile.workoutTime);
  const nudge: {
    icon: TileIconName;
    tone: 'dangerSoft' | 'primarySoft' | 'accentSoft' | 'hero';
    title: string;
    body: string;
    action?: { label: string; run: () => void };
  } = t.overdue.length
    ? {
        icon: 'alert-circle',
        tone: 'dangerSoft',
        title: say(
          `You haven’t logged ${slotName(t.overdue[0]).toLowerCase()}`,
          `${slotName(t.overdue[0])} log nahi hua`,
        ),
        body: say(
          'Log it so your numbers and streak stay right.',
          'Log karo taaki numbers aur streak sahi rahein.',
        ),
        action: {
          label: say(
            `Log ${slotName(t.overdue[0]).toLowerCase()}`,
            'Abhi log karo',
          ),
          run: () => setLogSlot(t.overdue[0]),
        },
      }
    : trainingDue
    ? {
        icon: 'barbell',
        tone: 'primarySoft',
        title: say(
          `Time for ${workout.session.title}`,
          `${workout.session.title} ka time`,
        ),
        body: say(
          `≈ ${workout.session.estMinutes} min. Even the first two exercises count.`,
          `≈ ${workout.session.estMinutes} min. Pehli do exercise bhi kaafi hain.`,
        ),
        action: {
          label: say('Start workout', 'Shuru karo'),
          run: () =>
            navigation.navigate('WorkoutSession', {
              sessionId: workout.session.id,
            }),
        },
      }
    : t.proteinGap >= 20 && hour >= 15
    ? {
        icon: 'nutrition',
        tone: 'accentSoft',
        title: say(
          `${t.proteinGap} g protein to go`,
          `${t.proteinGap} g protein baaki`,
        ),
        body: say(
          'Add one easy option from your kitchen.',
          'Rasoi se ek aasaan cheez add karo.',
        ),
        action: {
          label: say('Fix it', 'Theek karo'),
          run: () => openCard('protein'),
        },
      }
    : water < 4 && hour >= 13
    ? {
        icon: 'water',
        tone: 'primarySoft',
        title: say(
          `Only ${water} glasses of water so far`,
          `Abhi tak sirf ${water} glass paani`,
        ),
        body: say(
          'Have one now. Thirst often feels like hunger.',
          'Ek glass abhi piyo. Pyaas aksar bhook jaisi lagti hai.',
        ),
        action: {
          label: say('+1 glass', '+1 glass'),
          run: () => logWater(t.today, water + 1),
        },
      }
    : {
        icon: 'flame',
        tone: 'hero',
        title: say(
          `You’re on track · ${t.streak.days}-day streak`,
          `Sab sahi chal raha hai · ${t.streak.days} din ki streak`,
        ),
        body: t.consistency,
      };

  const openDef = card ? CARDS.find(x => x.id === card)! : null;
  const tabs = card ? CARD_TOPICS[card] : undefined;
  const topic = card ? (tabs ? tabs[tab].topic : SINGLE_TOPIC[card]) : null;
  const answer = topic ? answerTopic(topic, profile, ctx, hinglish) : null;
  const onNudgeHero = nudge.tone === 'hero';

  return (
    <Screen>
      <ScreenGuide guideKey="coach" steps={GUIDES.coach} />
      <GuideTarget id="coach.header">
        <View style={styles.header}>
          <View style={styles.flex}>
            <AppText variant="title">Coach</AppText>
            <AppText variant="caption" color="textMuted">
              {say(
                'Uses your plan · works offline',
                'Aapke plan se · offline chalta hai',
              )}
            </AppText>
          </View>
          <View style={[styles.langToggle, { backgroundColor: c.surfaceAlt }]}>
            {(['EN', 'हिं'] as const).map((label, i) => {
              const on = hinglish === (i === 1);
              return (
                <Pressable
                  key={label}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={i === 1 ? 'Hinglish' : 'English'}
                  onPress={() => setHinglish(i === 1)}
                  style={[
                    styles.langItem,
                    on && { backgroundColor: c.primary },
                  ]}
                >
                  <AppText variant="caption" color={on ? 'onPrimary' : 'text'}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </GuideTarget>

      {/* Right now */}
      <GuideTarget id="coach.now">
        <Tile tone={nudge.tone}>
          <TileHead
            icon={nudge.icon}
            label={say('Right now', 'Abhi')}
            color={onNudgeHero ? 'onHeroMuted' : 'textMuted'}
          />
          <AppText variant="heading" color={onNudgeHero ? 'onHero' : 'text'}>
            {nudge.title}
          </AppText>
          <AppText
            variant="small"
            color={onNudgeHero ? 'onHeroMuted' : 'textMuted'}
          >
            {nudge.body}
          </AppText>
          {nudge.action ? (
            <Button
              label={nudge.action.label}
              icon="arrow-forward"
              compact
              onPress={nudge.action.run}
            />
          ) : null}
        </Tile>
      </GuideTarget>

      {/* Action cards, two per row */}
      <GuideTarget id="coach.cards" style={styles.stack}>
        {[0, 2, 4, 6].map(start => (
          <BentoRow key={start}>
            {CARDS.slice(start, start + 2).map(x => (
              <Tile
                key={x.id}
                tone={x.tone}
                onPress={() => openCard(x.id)}
                accessibilityLabel={hinglish ? x.hi : x.en}
              >
                <View
                  style={[
                    styles.cardIcon,
                    {
                      backgroundColor:
                        x.tone === 'surface' ? c.primarySoft : c.surface,
                    },
                  ]}
                >
                  <Ionicons name={x.icon} size={20} color={c.primary} />
                </View>
                <AppText variant="bodyStrong" numberOfLines={3}>
                  {hinglish ? x.hi : x.en}
                </AppText>
              </Tile>
            ))}
          </BentoRow>
        ))}
      </GuideTarget>

      {/* Ask anything */}
      <GuideTarget id="coach.ask">
        <Tile>
          <TileHead
            icon="chatbubble-ellipses"
            label={say('Ask anything', 'Kuch bhi poocho')}
            color="primary"
          />
          <View style={styles.askRow}>
            <TextInput
              accessibilityLabel="Ask your coach"
              style={[
                styles.input,
                {
                  color: c.text,
                  backgroundColor: c.surfaceAlt,
                  borderColor: c.border,
                },
              ]}
              placeholder={say(
                'e.g. Is rice okay at night?',
                'jaise: raat ko chawal chalega?',
              )}
              placeholderTextColor={c.textMuted}
              value={question}
              onChangeText={setQuestion}
              onSubmitEditing={() => ask(question)}
              returnKeyType="send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send question"
              disabled={!question.trim()}
              onPress={() => ask(question)}
              style={[
                styles.sendBtn,
                { backgroundColor: question.trim() ? c.primary : c.surfaceAlt },
              ]}
            >
              <Ionicons
                name="arrow-up"
                size={20}
                color={question.trim() ? c.onPrimary : c.textMuted}
              />
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {COMMON_PROMPTS.map(p => (
              <Pressable
                key={p}
                accessibilityRole="button"
                onPress={() => ask(p)}
                style={[styles.chip, { borderColor: c.border }]}
              >
                <AppText variant="caption" color="primary">
                  {p}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
          {asked ? (
            <View style={[styles.answer, { backgroundColor: c.surfaceAlt }]}>
              <AppText variant="caption" color="textMuted">
                “{asked.q}”
              </AppText>
              <RichText text={asked.answer.message} />
              {asked.answer.proposal ? (
                asked.applied ? (
                  <Banner
                    tone="info"
                    title={say(
                      'Done. Your plan is updated.',
                      'Ho gaya. Plan update ho gaya.',
                    )}
                  />
                ) : (
                  <Button
                    label={asked.answer.proposal.applyText}
                    icon="checkmark"
                    compact
                    onPress={() => applyProposal(asked.answer.proposal!)}
                  />
                )
              ) : null}
            </View>
          ) : null}
        </Tile>
      </GuideTarget>

      <AppText variant="caption" color="textMuted" align="center">
        {say(
          'General fitness guidance, not medical advice.',
          'Aam fitness salah, doctor ki salah nahi.',
        )}
      </AppText>

      {/* The card's answer and its actions */}
      <Sheet
        visible={card !== null}
        onClose={() => setCard(null)}
        title={openDef ? (hinglish ? openDef.hi : openDef.en) : ''}
      >
        {tabs ? (
          <View style={styles.tabs}>
            {tabs.map((x, i) => (
              <Pressable
                key={x.topic}
                accessibilityRole="tab"
                accessibilityState={{ selected: i === tab }}
                onPress={() => setTab(i)}
                style={[
                  styles.tab,
                  { backgroundColor: i === tab ? c.primary : c.surfaceAlt },
                ]}
              >
                <AppText
                  variant="caption"
                  color={i === tab ? 'onPrimary' : 'text'}
                >
                  {hinglish ? x.hi : x.en}
                </AppText>
              </Pressable>
            ))}
          </View>
        ) : null}

        {card === 'days' ? (
          <>
            <AppText variant="body" color="textMuted">
              {say(
                'Pick what you can really keep up. Rest days are placed in between for you.',
                'Utne din chuno jitne sach mein ho sakein. Beech mein rest days apne aap lagenge.',
              )}
            </AppText>
            <Stepper
              label={say('Workout days a week', 'Hafte mein workout')}
              value={say(`${days} days`, `${days} din`)}
              onDecrement={() => setDays(d => Math.max(2, d - 1))}
              onIncrement={() => setDays(d => Math.min(6, d + 1))}
            />
            <Button
              label={
                days === profile.daysPerWeek
                  ? say('This is your plan now', 'Abhi yahi plan hai')
                  : say(`Switch to ${days} days`, `${days} din kar do`)
              }
              icon="checkmark"
              disabled={days === profile.daysPerWeek}
              onPress={() => {
                updateProfile({ daysPerWeek: days });
                setCard(null);
              }}
            />
          </>
        ) : answer ? (
          <RichText text={answer.message} />
        ) : null}

        {/* What each card can do, beyond the advice */}
        {card === 'eat_now' ? (
          <View style={styles.actions}>
            <Button
              label={say(
                `Log ${slotName(nowSlot).toLowerCase()}`,
                `${slotName(nowSlot)} log karo`,
              )}
              icon="checkmark"
              onPress={() => handOff(() => setLogSlot(nowSlot))}
            />
            <Button
              label={say('I ate something else', 'Kuch aur khaya')}
              variant="secondary"
              icon="add"
              onPress={() => handOff(() => setAddSlot(nowSlot))}
            />
            <Button
              label={say('Open today’s full plan', 'Aaj ka pura plan')}
              variant="ghost"
              compact
              onPress={() => {
                setCard(null);
                navigation.navigate('Food');
              }}
            />
          </View>
        ) : null}

        {card === 'protein' && t.proteinIdeas.length ? (
          <View style={styles.actions}>
            <AppText variant="overline" color="textMuted">
              {say(
                `Add to ${slotName(nowSlot).toLowerCase()} in one tap`,
                `Ek tap mein ${slotName(nowSlot).toLowerCase()} mein jodo`,
              )}
            </AppText>
            {t.proteinIdeas.map(idea => {
              const food = foodsByKey[idea.foodKey];
              if (!food) return null;
              const done = added.includes(idea.foodKey);
              return (
                <View
                  key={idea.foodKey}
                  style={[styles.ideaRow, { borderColor: c.border }]}
                >
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong">{food.name}</AppText>
                    <AppText variant="caption" color="textMuted">
                      {food.units[0].label} · +{idea.proteinG} g protein
                    </AppText>
                  </View>
                  <Button
                    label={done ? say('Added', 'Jud gaya') : say('Add', 'Jodo')}
                    icon={done ? 'checkmark' : 'add'}
                    variant={done ? 'ghost' : 'secondary'}
                    compact
                    disabled={done}
                    onPress={() => addProteinFood(idea.foodKey)}
                  />
                </View>
              );
            })}
          </View>
        ) : null}

        {card === 'missed' ? (
          <View style={styles.actions}>
            {workout.doneToday ? (
              <Banner
                tone="info"
                title={say(
                  'Today’s workout is already done. Nicely done!',
                  'Aaj ka workout ho chuka hai. Shabaash!',
                )}
              />
            ) : (
              <>
                <Button
                  label={say(
                    `Start ${workout.session.title}`,
                    `${workout.session.title} shuru karo`,
                  )}
                  icon="play"
                  onPress={() => {
                    setCard(null);
                    navigation.navigate('WorkoutSession', {
                      sessionId: workout.session.id,
                    });
                  }}
                />
                <Button
                  label={say(
                    'Rest today, continue tomorrow',
                    'Aaj rest, kal se phir',
                  )}
                  variant="secondary"
                  icon="bed-outline"
                  onPress={() => {
                    logWorkout({
                      date: t.today,
                      sessionId: workout.session.id,
                      status: 'skipped',
                    });
                    setCard(null);
                  }}
                />
              </>
            )}
          </View>
        ) : null}

        {card === 'stuck' ? (
          <View style={styles.actions}>
            {ctx.weightKgPerWeek != null ? (
              <AppText variant="small" color="textMuted">
                {say(
                  `Your trend: ${
                    ctx.weightKgPerWeek > 0 ? '+' : ''
                  }${ctx.weightKgPerWeek.toFixed(1)} kg a week.`,
                  `Aapka trend: ${
                    ctx.weightKgPerWeek > 0 ? '+' : ''
                  }${ctx.weightKgPerWeek.toFixed(1)} kg/hafta.`,
                )}
              </AppText>
            ) : null}
            <Button
              label={say('Do my weekly check-in', 'Weekly check-in karo')}
              icon="analytics-outline"
              onPress={() => handOff(() => setShowCheckin(true))}
            />
            <Button
              label={say('Log today’s weight', 'Aaj ka weight likho')}
              variant="secondary"
              icon="scale-outline"
              onPress={() => {
                setCard(null);
                navigation.navigate('Habits');
              }}
            />
          </View>
        ) : null}

        {card === 'fasting' ? (
          <Button
            label={
              profile.fasting
                ? say('Manage vrat mode', 'Vrat mode badlo')
                : say('Turn on vrat / roza mode', 'Vrat / roza mode on karo')
            }
            icon="moon-outline"
            onPress={() => handOff(() => setShowFasting(true))}
          />
        ) : null}

        {card === 'recover' && tabs?.[tab].topic === 'water' ? (
          <Button
            label={say(`+1 glass (now ${water})`, `+1 glass (abhi ${water})`)}
            icon="water-outline"
            onPress={() => logWater(t.today, water + 1)}
          />
        ) : null}
      </Sheet>

      <LogMealSheet
        slot={logSlot}
        date={t.today}
        items={t.meals.items}
        slotLabels={t.fasting?.rule.slotLabels}
        onClose={() => setLogSlot(null)}
        onAteOther={setAddSlot}
      />
      <AddFoodSheet
        visible={addSlot !== null}
        date={t.today}
        initialSlot={addSlot ?? undefined}
        onClose={() => setAddSlot(null)}
      />
      <CheckinSheet
        visible={showCheckin}
        profile={profile}
        onClose={() => setShowCheckin(false)}
      />
      <FastingSheet
        visible={showFasting}
        profile={profile}
        onClose={() => setShowFasting(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stack: { gap: space.lg },
  langToggle: { flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  langItem: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
  },
  cardIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: space.lg,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { gap: space.xs },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  answer: { gap: space.sm, padding: space.md, borderRadius: radius.md },
  tabs: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
  tab: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
  },
  actions: { gap: space.sm, marginTop: space.sm },
  ideaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
