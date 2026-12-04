import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import type { FoodCategory } from '@/catalog/types';
import {
  AppText,
  Banner,
  BentoRow,
  Button,
  Chip,
  ChoiceCard,
  ChoiceGrid,
  ChoiceTile,
  Field,
  Stepper,
  Tile,
  TileHead,
  radius,
  space,
  useColors,
  type TileIconName,
} from '@/design';
import { calculateTargets } from '@/domain/energy';
import { CATEGORY_LABELS, isFoodAllowed } from '@/domain/foods';
import {
  EQUIPMENT,
  GOAL_LABELS,
  ProfileSchema,
  SESSION_MINUTES,
  type DietType,
  type Equipment,
  type ProfileDraft,
  type ReminderPrefs,
  type SafetyAnswers,
} from '@/domain/profile';
import { PROGRAMS, programEndDate } from '@/domain/program';
import { assessSafety } from '@/domain/safety';
import { toISODate } from '@/domain/streaks';
import { generateWeeklyPlan } from '@/domain/workouts';
import { ProgramPicker } from '@/features/program/ProgramPicker';

import { DRAFT_DEFAULTS, formatTime, shiftTime } from './flow';

export interface StepProps {
  draft: ProfileDraft;
  update: (patch: ProfileDraft) => void;
}

function StepTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.title}>
      <AppText variant="title">{title}</AppText>
      {subtitle ? (
        <AppText variant="body" color="textMuted">
          {subtitle}
        </AppText>
      ) : null}
    </View>
  );
}

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);

/** One question group in its own tile, so each step reads as a few clear blocks. */
function Group({ icon, label, caption, children }: { icon: TileIconName; label: string; caption?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Tile>
        <TileHead icon={icon} label={label} color="primary" />
        {caption ? (
          <AppText variant="caption" color="textMuted">
            {caption}
          </AppText>
        ) : null}
        {children}
      </Tile>
    </View>
  );
}

// ---------------------------------------------------------------------------

function NumberInput({ label, unit, value, onChange, helper }: { label: string; unit?: string; value?: number; onChange: (n?: number) => void; helper?: string }) {
  const [text, setText] = useState(value != null ? String(value) : '');
  return (
    <Field
      label={label}
      unit={unit}
      numeric
      helper={helper}
      value={text}
      onChangeText={(t) => {
        const clean = t.replace(',', '.').replace(/[^0-9.]/g, '');
        setText(clean);
        const n = Number(clean);
        onChange(clean && Number.isFinite(n) ? n : undefined);
      }}
    />
  );
}

export function BasicsStep({ draft, update }: StepProps) {
  return (
    <>
      <StepTitle title="A little about you" subtitle="We use this to work out how much you should eat. A rough guess is fine, and nothing here is shared." />
      <Group icon="person" label="You">
        <Field
          label="What should we call you? (optional)"
          value={draft.displayName ?? ''}
          onChangeText={(t) => update({ displayName: t.slice(0, 40) || undefined })}
          placeholder="First name or nickname"
        />
        <View style={styles.row}>
          <View style={styles.flex}>
            <NumberInput label="Age" unit="yrs" value={draft.age} onChange={(n) => update({ age: n != null ? Math.round(n) : undefined })} />
          </View>
          <View style={styles.flex}>
            <NumberInput label="Height" unit="cm" value={draft.heightCm} onChange={(n) => update({ heightCm: n })} />
          </View>
          <View style={styles.flex}>
            <NumberInput label="Weight" unit="kg" value={draft.weightKg} onChange={(n) => update({ weightKg: n })} />
          </View>
        </View>
      </Group>
      <Group icon="body" label="Sex used for energy estimates" caption="Formulas differ slightly. “Prefer not to say” uses an average.">
        <ChoiceGrid columns={3}>
          {(
            [
              ['female', 'Female', 'female'],
              ['male', 'Male', 'male'],
              ['unspecified', 'Prefer not to say', 'person'],
            ] as const
          ).map(([key, label, icon]) => (
            <ChoiceTile key={key} icon={icon} title={label} selected={draft.sex === key} onPress={() => update({ sex: key })} />
          ))}
        </ChoiceGrid>
      </Group>
    </>
  );
}

export function ProgramStep({ draft, update }: StepProps) {
  return (
    <>
      <StepTitle title="What do you want to achieve?" subtitle="Your whole plan is built around this: meals, workouts and daily habits. You can switch later." />
      <ProgramPicker
        value={draft.program}
        onChange={({ key, weeks }) => {
          const def = PROGRAMS[key];
          // The program decides the calorie goal and which muscles get extra work.
          update({ program: { key, weeks, startDate: toISODate(new Date()) }, goal: def.goal, focusAreas: def.focusAreas });
        }}
      />
    </>
  );
}

export function GoalStep({ draft, update }: StepProps) {
  return (
    <>
      <StepTitle title="Your starting point" subtitle="So the first weeks feel doable, not scary. There are no wrong answers." />
      <Group icon="barbell" label="Training experience">
        <ChoiceGrid columns={3}>
          {(
            [
              ['beginner', 'New or restarting', 'leaf'],
              ['intermediate', '6+ months', 'trending-up'],
              ['advanced', '2+ years', 'trophy'],
            ] as const
          ).map(([key, label, icon]) => (
            <ChoiceTile key={key} icon={icon} title={label} selected={draft.experience === key} onPress={() => update({ experience: key })} />
          ))}
        </ChoiceGrid>
      </Group>
      <Group icon="walk" label="How active is a normal day?" caption="Not counting planned workouts.">
        <ChoiceGrid>
          {(
            [
              ['sedentary', 'Mostly sitting', 'Desk job, little walking', 'laptop-outline'],
              ['light', 'Lightly active', 'Some walking, housework', 'walk-outline'],
              ['moderate', 'Moderately active', 'On your feet a lot', 'footsteps-outline'],
              ['active', 'Very active', 'Physical job or lots of walking', 'bicycle-outline'],
            ] as const
          ).map(([key, title, description, icon]) => (
            <ChoiceTile key={key} icon={icon} title={title} description={description} selected={draft.activityLevel === key} onPress={() => update({ activityLevel: key })} />
          ))}
        </ChoiceGrid>
      </Group>
    </>
  );
}

export function FocusStep({ draft, update }: StepProps) {
  const { focusAreas } = useCatalog();
  const selected = draft.focusAreas ?? [];
  const pick = (key: string) => {
    const area = focusAreas.find((f) => f.key === key);
    // "Full body" and specific areas are mutually exclusive.
    if (!area?.muscles.length) return update({ focusAreas: [key] });
    const specific = toggle(
      selected.filter((k) => focusAreas.find((f) => f.key === k)?.muscles.length),
      key,
    );
    update({ focusAreas: specific.length ? specific : [focusAreas.find((f) => !f.muscles.length)?.key ?? key] });
  };
  return (
    <>
      <StepTitle title="Which area bothers you most?" subtitle="Pick one or two. We’ll add extra exercises for those muscles." />
      <ChoiceGrid>
        {focusAreas.map((f) => (
          <ChoiceTile key={f.key} role="checkbox" title={f.label} description={f.description} selected={selected.includes(f.key)} onPress={() => pick(f.key)} />
        ))}
      </ChoiceGrid>
      <Banner tone="info" title="The honest truth about “spot reduction”">
        Your body loses fat from everywhere at once, not from one chosen spot. Eating in a small deficit does that part. Training the area you pick builds the muscle underneath, so it looks firmer as the fat comes off.
      </Banner>
    </>
  );
}

const EQUIPMENT_LABELS: Record<Equipment, string> = {
  dumbbells: 'Dumbbells',
  resistance_band: 'Resistance band',
  pullup_bar: 'Pull-up bar',
  yoga_mat: 'Yoga mat',
  kettlebell: 'Kettlebell',
  full_gym: 'Full gym',
};

export function TrainingStep({ draft, update }: StepProps) {
  const days = draft.daysPerWeek ?? DRAFT_DEFAULTS.daysPerWeek!;
  return (
    <>
      <StepTitle title="Where will you train?" subtitle="Every plan works with what you have. No equipment is needed to start." />
      <ChoiceGrid>
        <ChoiceTile icon="home" title="At home" description="Bodyweight and simple equipment" selected={draft.location === 'home'} onPress={() => update({ location: 'home' })} />
        <ChoiceTile icon="fitness" title="At a gym" description="Machines, barbells, dumbbells" selected={draft.location === 'gym'} onPress={() => update({ location: 'gym' })} />
      </ChoiceGrid>

      {draft.location === 'home' ? (
        <Group icon="construct" label="Anything at home?" caption="Skip if you have nothing. A chair, wall and floor are enough.">
          <View style={styles.wrap}>
            {EQUIPMENT.filter((e) => e !== 'full_gym').map((e) => (
              <Chip
                key={e}
                label={EQUIPMENT_LABELS[e]}
                selected={(draft.equipment ?? []).includes(e)}
                onPress={() => update({ equipment: toggle(draft.equipment ?? [], e) })}
              />
            ))}
          </View>
        </Group>
      ) : null}

      <Group icon="calendar" label="Days per week" caption="Fewer days done consistently beat an ambitious plan.">
        <Stepper
          label="Training days"
          value={`${days}`}
          onDecrement={() => update({ daysPerWeek: Math.max(2, days - 1) })}
          onIncrement={() => update({ daysPerWeek: Math.min(6, days + 1) })}
        />
      </Group>
      <Group icon="timer" label="Time per session">
        <View style={styles.wrap}>
          {SESSION_MINUTES.map((m) => (
            <Chip key={m} role="radio" label={`${m} min`} selected={(draft.sessionMinutes ?? 30) === m} onPress={() => update({ sessionMinutes: m })} />
          ))}
        </View>
      </Group>
    </>
  );
}

const DIETS: [DietType, string, TileIconName][] = [
  ['vegetarian', 'Vegetarian', 'leaf'],
  ['eggetarian', 'Eggetarian', 'egg'],
  ['non_vegetarian', 'Non-vegetarian', 'fish'],
  ['vegan', 'Vegan', 'flower'],
];
const STAPLES = ['roti', 'rice', 'dal', 'mixed_sabzi', 'curd'];

export function FoodStep({ draft, update }: StepProps) {
  const { foods: FOODS } = useCatalog();
  const diet = draft.dietType;
  const selected = draft.householdFoods ?? [];
  const categories = (Object.keys(CATEGORY_LABELS) as FoodCategory[]).filter((c) => c !== 'outside');
  const staples = FOODS.filter((f) => STAPLES.includes(f.key) && (!diet || isFoodAllowed(f, diet)));

  const [showAll, setShowAll] = useState(false);
  const setDiet = (d: DietType) => {
    // Drop anything the new diet excludes so we never suggest it later.
    const kept = selected.filter((k) => {
      const f = FOODS.find((x) => x.key === k);
      return f ? isFoodAllowed(f, d) : false;
    });
    // Start from the everyday staples, so most people can just continue.
    const starters = kept.length ? kept : FOODS.filter((f) => STAPLES.includes(f.key) && isFoodAllowed(f, d)).map((f) => f.key);
    update({ dietType: d, householdFoods: starters });
  };

  return (
    <>
      <StepTitle
        title="What does your kitchen usually make?"
        subtitle="Your plan starts from the food you already eat. We won’t push protein powders or expensive “diet foods”."
      />
      <ChoiceGrid>
        {DIETS.map(([key, label, icon]) => (
          <ChoiceTile key={key} icon={icon} title={label} selected={diet === key} onPress={() => setDiet(key)} />
        ))}
      </ChoiceGrid>

      {diet ? (
        <Group
          icon="restaurant"
          label={`Foods you eat most weeks · ${selected.length} picked`}
          caption="We’ve ticked the everyday basics. Add anything else your home cooks often (at least 3 in total)."
        >
          {!showAll ? (
          <View style={styles.wrap}>
            {FOODS.filter((f) => selected.includes(f.key)).map((f) => (
              <Chip key={f.key} label={f.name} selected onPress={() => update({ householdFoods: toggle(selected, f.key) })} />
            ))}
            {!selected.length
              ? staples.map((f) => <Chip key={f.key} label={f.name} selected={false} onPress={() => update({ householdFoods: toggle(selected, f.key) })} />)
              : null}
          </View>
          ) : null}
          <Button
            label={showAll ? 'Done adding' : 'Add more foods'}
            icon={showAll ? 'checkmark' : 'add'}
            variant="secondary"
            compact
            onPress={() => setShowAll((v) => !v)}
          />
          {showAll && categories.map((cat) => {
            const foods = FOODS.filter((f) => f.category === cat && isFoodAllowed(f, diet));
            if (!foods.length) return null;
            return (
              <View key={cat} style={styles.stackSm}>
                <AppText variant="overline" color="textMuted">
                  {CATEGORY_LABELS[cat]}
                </AppText>
                <View style={styles.wrap}>
                  {foods.map((f) => (
                    <Chip key={f.key} label={f.name} selected={selected.includes(f.key)} onPress={() => update({ householdFoods: toggle(selected, f.key) })} />
                  ))}
                </View>
              </View>
            );
          })}
        </Group>
      ) : null}

      <Group icon="wallet" label="Weekly food budget" caption="We only suggest foods that fit your budget.">
        <ChoiceGrid columns={3}>
          {(
            [
              ['tight', 'Tight', 'Everyday staples', 'wallet-outline'],
              ['moderate', 'Moderate', 'Some eggs or dairy', 'cash-outline'],
              ['comfortable', 'Comfortable', 'Paneer and more', 'diamond-outline'],
            ] as const
          ).map(([key, title, description, icon]) => (
            <ChoiceTile key={key} icon={icon} title={title} description={description} selected={draft.budget === key} onPress={() => update({ budget: key })} />
          ))}
        </ChoiceGrid>
      </Group>
    </>
  );
}

const REMINDERS: { key: keyof ReminderPrefs; label: string; icon: TileIconName }[] = [
  { key: 'workout', label: 'Workout reminder', icon: 'alarm-outline' },
  { key: 'meals', label: 'Meal logging nudges', icon: 'restaurant-outline' },
  { key: 'water', label: 'Water every 2 hours', icon: 'water-outline' },
  { key: 'sleep', label: 'Wind-down reminder', icon: 'moon-outline' },
  { key: 'weighIn', label: 'Weekly weigh-in & check-in', icon: 'scale-outline' },
];

export function ScheduleStep({ draft, update }: StepProps) {
  const d = { ...DRAFT_DEFAULTS, ...draft } as Required<Pick<ProfileDraft, 'wakeTime' | 'sleepTime' | 'workoutTime' | 'reminders'>>;
  const time = (key: 'wakeTime' | 'sleepTime' | 'workoutTime', label: string) => (
    <Stepper
      label={label}
      value={formatTime(d[key])}
      onDecrement={() => update({ [key]: shiftTime(d[key], -15) })}
      onIncrement={() => update({ [key]: shiftTime(d[key], 15) })}
    />
  );
  return (
    <>
      <StepTitle title="Your daily rhythm" subtitle="We’ll time reminders around your day. You can turn any of them off later." />
      <Group icon="time" label="Your day">
        {time('wakeTime', 'Wake up')}
        {time('workoutTime', 'Workout')}
        {time('sleepTime', 'Bedtime')}
      </Group>
      <Group icon="notifications" label="Reminders" caption="Gentle nudges only. Never guilt trips. Tap to turn on or off.">
        <ChoiceGrid>
          {REMINDERS.map((r) => (
            <ChoiceTile
              key={r.key}
              role="checkbox"
              icon={r.icon}
              title={r.label}
              selected={!!d.reminders[r.key]}
              onPress={() => update({ reminders: { ...d.reminders, [r.key]: !d.reminders[r.key] } })}
            />
          ))}
        </ChoiceGrid>
      </Group>
    </>
  );
}

const SAFETY_QUESTIONS: [keyof SafetyAnswers, string][] = [
  ['heartCondition', 'A doctor has said I have a heart condition'],
  ['chestPainOrFainting', 'I get chest pain, dizziness or faint during activity'],
  ['pregnantOrPostpartum', 'I am pregnant or gave birth in the last 6 months'],
  ['eatingDisorderHistory', 'I have a history of an eating disorder'],
  ['recentSurgeryOrInjury', 'I had surgery or an injury in the last 6 months'],
  ['diabetesOrBpMedication', 'I take medicine for diabetes or blood pressure'],
];

export function SafetyStep({ draft, update }: StepProps) {
  const answers = draft.safety ?? DRAFT_DEFAULTS.safety!;
  const flagged = SAFETY_QUESTIONS.some(([k]) => answers[k]);
  return (
    <>
      <StepTitle title="A quick safety check" subtitle="Select any that apply. This helps us keep your plan safe. It is not a diagnosis." />
      {/* Full sentences stay as full-width rows: these must be read, not skimmed. */}
      <View style={styles.stack}>
        {SAFETY_QUESTIONS.map(([k, label]) => (
          <ChoiceCard key={k} role="checkbox" title={label} selected={answers[k]} onPress={() => update({ safety: { ...answers, [k]: !answers[k] } })} />
        ))}
      </View>
      {flagged ? (
        <Banner tone="caution" title="Thanks for telling us">
          We’ll keep things gentle. Please check with your doctor before starting a new exercise or eating plan.
        </Banner>
      ) : (
        <AppText variant="small" color="textMuted">
          None of these apply? Just continue.
        </AppText>
      )}
    </>
  );
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function SummaryStep({ draft }: StepProps) {
  const c = useColors();
  const catalog = useCatalog();
  const parsed = ProfileSchema.safeParse({ ...draft, createdAt: new Date().toISOString() });
  if (!parsed.success) {
    return <Banner tone="caution" title="A few answers are missing">Go back and complete the earlier steps.</Banner>;
  }
  const p = parsed.data;
  const targets = calculateTargets(p);
  const plan = generateWeeklyPlan(p, catalog);
  const safety = assessSafety(p.safety, p.age);

  return (
    <>
      <StepTitle title={`Here’s your plan${p.displayName ? `, ${p.displayName}` : ''}`} subtitle={`Goal: ${GOAL_LABELS[p.goal]}. You don’t need to count anything: your daily meal plan already adds up to these numbers.`} />
      {safety.level === 'consult' ? (
        <Banner tone="consult" title="Please talk to a doctor first">
          {`${safety.reasons.join(' ')} We’ve set a gentle, low-impact plan. Please get medical clearance before increasing intensity.`}
        </Banner>
      ) : safety.level === 'caution' ? (
        <Banner tone="caution" title="We’ve kept things gentle">{safety.reasons.join(' ')}</Banner>
      ) : null}

      {p.program ? <ProgramSummary program={p.program} /> : null}

      <BentoRow>
        <Tile tone="hero">
          <TileHead icon="flame" label="Daily energy" color="onHeroMuted" />
          <AppText variant="metric" color="onHero">
            {targets.calories.mid}
          </AppText>
          <AppText variant="caption" color="onHeroMuted">
            kcal a day: the energy from your food
          </AppText>
        </Tile>
        <Tile tone="hero">
          <TileHead icon="nutrition" label="Protein" color="onHeroMuted" />
          <AppText variant="metric" color="onHero">
            {targets.protein.mid} g
          </AppText>
          <AppText variant="caption" color="onHeroMuted">
            a day: keeps you full and strong
          </AppText>
        </Tile>
      </BentoRow>

      <Tile>
        <TileHead icon="calendar" label={`Your week · ${plan.sessions.length}-session rotation · ${p.sessionMinutes} min`} color="primary" />
        <View style={styles.weekStrip}>
          {DAY_NAMES.map((name, day) => {
            const idx = plan.trainingWeekdays.indexOf(day);
            const training = idx >= 0;
            return (
              <View key={name} style={[styles.weekCell, { backgroundColor: training ? c.primarySoft : c.surfaceAlt }]}>
                <AppText variant="caption" color={training ? 'primary' : 'textMuted'}>
                  {name}
                </AppText>
                <Ionicons name={training ? 'barbell' : 'leaf-outline'} size={16} color={training ? c.primary : c.textMuted} />
              </View>
            );
          })}
        </View>
        {plan.trainingWeekdays.map((d, i) => (
          <AppText key={d} variant="small" color="textMuted">
            <AppText variant="small">{DAY_NAMES[d]}</AppText> · {plan.sessions[i % plan.sessions.length].title}
          </AppText>
        ))}
        <AppText variant="caption" color="textMuted">
          Other days: a walk and light stretching. Missed a session? We simply pick up where you left off.
        </AppText>
      </Tile>

      <Tile>
        <TileHead icon="sparkles" label="What happens next" color="primary" />
        {([
          ['sunny', 'Open Today each morning. It shows what to eat and when to train.'],
          ['checkmark-circle', 'Tick each meal when you eat it. Ate something else? Tap Change.'],
          ['chatbubble-ellipses', 'Stuck or unsure? Ask the Coach tab anything, in English or Hinglish.'],
          ['calendar', 'Every week we check in and adjust the plan to how you’re doing.'],
        ] as const).map(([icon, text]) => (
          <View key={text} style={styles.nextRow}>
            <Ionicons name={icon} size={18} color={c.primary} />
            <AppText variant="small" style={styles.flex}>
              {text}
            </AppText>
          </View>
        ))}
      </Tile>

      {targets.notes.map((n) => (
        <AppText key={n} variant="small" color="textMuted">
          • {n}
        </AppText>
      ))}
    </>
  );
}

function ProgramSummary({ program }: { program: NonNullable<ProfileDraft['program']> }) {
  const c = useColors();
  const def = PROGRAMS[program.key];
  // The program officially starts today, when onboarding finishes.
  const end = programEndDate({ ...program, startDate: toISODate(new Date()) });
  const [y, m, d] = end.split('-').map(Number);
  const endLabel = new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <Tile tone="accentSoft">
      <View style={styles.programRow}>
        <View style={[styles.programIcon, { backgroundColor: c.accent }]}>
          <Ionicons name={def.icon} size={22} color={c.surface} />
        </View>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">
            {program.weeks}-week {def.title.toLowerCase()} program
          </AppText>
          <AppText variant="small" color="textMuted">
            Starts today · finishes {endLabel}
          </AppText>
        </View>
      </View>
    </Tile>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row' },
  programRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  programIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { gap: space.sm, marginBottom: space.xs },
  row: { flexDirection: 'row', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stack: { gap: space.sm },
  stackSm: { gap: space.sm, marginTop: space.xs },
  flex: { flex: 1 },
  nextRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  weekStrip: { flexDirection: 'row', gap: space.xs },
  weekCell: { flex: 1, alignItems: 'center', gap: space.xxs, paddingVertical: space.sm, borderRadius: radius.md },
});
