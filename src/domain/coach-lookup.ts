/**
 * Offline look-ups for the coach: "how much protein in paneer?" answered from the food catalogue,
 * "how do I do a squat?" from the exercise catalogue. No network, no model.
 */
import type { Exercise, Food } from '@/catalog/types';

import { hasKeyword, normalize } from './coach-text';
import { plainMuscles } from './plain-words';

type Say = (en: string, hi: string) => string;

/** Everyday names people type that the catalogue spells differently. */
const FOOD_ALIASES: Record<string, string> = {
  egg: 'boiled_egg',
  eggs: 'boiled_egg',
  anda: 'boiled_egg',
  ande: 'boiled_egg',
  paneer: 'paneer',
  chicken: 'chicken_curry',
  murga: 'chicken_curry',
  fish: 'fish_curry',
  machli: 'fish_curry',
  aloo: 'aloo_sabzi',
  potato: 'aloo_sabzi',
  sabzi: 'mixed_sabzi',
  sabji: 'mixed_sabzi',
  bread: 'bread_toast',
  toast: 'bread_toast',
  chana: 'roasted_chana',
  rajma: 'rajma_chole',
  chole: 'rajma_chole',
  soya: 'soya_chunks',
  sprouts: 'sprouts',
  fruit: 'seasonal_fruit',
  apple: 'seasonal_fruit',
  tea: 'chai',
  lassi: 'sweet_lassi',
  naan: 'butter_naan',
  biryani: 'veg_biryani',
  momos: 'veg_momos',
  burger: 'veg_burger',
  sandwich: 'veg_sandwich',
  golgappa: 'pani_puri',
  noodles: 'maggi',
  coffee: 'cold_coffee',
  dates: 'dates',
  khajoor: 'dates',
  rice: 'rice',
  dahi: 'curd',
  doodh: 'milk',
};

/** Words in catalogue names that say nothing about which food it is. */
const FILLER = new Set(['plain', 'cooked', 'restaurant', 'with', 'or', 'and', 'the', 'water', 'boiled', 'roasted', 'steamed', 'wale', 'ke']);

/** Words that ask for numbers, so a food name plus one of these means "tell me about this food". */
const NUMBER_WORDS = ['calorie', 'kcal', 'protein', 'kitna', 'how much', 'how many', 'nutrition', 'macros', 'fat in', 'carbs in'];

/** Words that ask how to do a move. */
const HOW_TO = ['how to do', 'how do i do', 'how should i do', 'kaise karte', 'kaise kare', 'kaise karun', 'kaise karna', 'technique', 'sahi tarika', 'right form', 'correct form'];

/** "push ups", "push-up" and "pushup" all mean the catalogue's "Pushups". */
const moveWords = (q: string) =>
  q.replace(/\bpush ?ups?\b/g, 'pushups').replace(/\bpull ?ups?\b/g, 'pullups').replace(/\bsit ?ups?\b/g, 'sit up');

const singular = (t: string) => (t.length > 4 && t.endsWith('es') ? t.slice(0, -2) : t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t);

const phraseIn = (text: string, phrase: string) => ` ${text} `.includes(` ${phrase} `);

/** Names a food can be asked by: each part of its catalogue name, cleaned, plus its key. */
function foodNames(food: Food): string[] {
  const parts = food.name
    .split(/[/()+,]/)
    .map((p) => normalize(p).split(' ').filter((w) => !FILLER.has(w)).join(' '))
    .filter((p) => p.length >= 3);
  return [...new Set([...parts, normalize(food.key.replace(/_/g, ' '))])];
}

/** The food the question is about, preferring the longest name found ("paneer tikka" over "paneer"). */
export function findFood(query: string, foods: Food[]): Food | null {
  const q = normalize(query);
  let best: { food: Food; len: number } | null = null;
  for (const food of foods) {
    for (const name of foodNames(food)) {
      if (phraseIn(q, name) && (!best || name.length > best.len)) best = { food, len: name.length };
    }
  }
  if (best) return best.food;
  for (const token of q.split(' ')) {
    const key = FOOD_ALIASES[token] ?? FOOD_ALIASES[singular(token)];
    const food = key ? foods.find((f) => f.key === key) : undefined;
    if (food) return food;
  }
  return null;
}

export const asksForNumbers = (query: string) => {
  const q = normalize(query);
  return NUMBER_WORDS.some((w) => hasKeyword(q, w));
};

export const asksHowTo = (query: string) => {
  const q = normalize(query);
  return HOW_TO.some((w) => hasKeyword(q, w));
};

/** Portion labels read as plain words: "(≈150 g)" becomes "(about 150 g)". */
const plainLabel = (label: string) => label.replace(/≈\s*/g, 'about ');

/** Calories and protein for each household portion, with one plain verdict. */
export function foodAnswer(food: Food, say: Say): string {
  const lines = food.units.slice(0, 3).map((u) => `• ${plainLabel(u.label)}: **${u.kcal} kcal**, **${u.proteinG} g protein**`);
  const u = food.units[0];
  const proteinPer100 = u.kcal ? (u.proteinG / u.kcal) * 100 : 0;
  const verdict =
    proteinPer100 >= 8
      ? say('A good protein source. Easy to add to any meal. 💪', 'Achha protein source hai. Kisi bhi meal mein jod sakte ho. 💪')
      : u.kcal >= 300
      ? say('Quite heavy. Fine sometimes, just keep the portion small and skip extra oil or butter.', 'Thoda heavy hai. Kabhi-kabhi theek hai, bas portion chhota rakho aur extra tel/butter mat lo.')
      : say('Fine as part of a normal meal. Pair it with dal, curd or paneer for protein.', 'Normal meal ke saath theek hai. Protein ke liye dal, dahi ya paneer saath lo.');
  return `**${food.name}**\n${lines.join('\n')}\n\n${verdict}\n\n${say('Numbers are for a typical home portion.', 'Ye ghar ke normal portion ke hisaab se hai.')}`;
}

/** The exercise asked about: an exact name first, else the simplest common move with that word. */
export function findExercise(query: string, exercises: Exercise[]): Exercise | null {
  const q = moveWords(normalize(query));
  const tokens = new Set(q.split(' ').map(singular));
  const exact = exercises
    .filter((e) => phraseIn(q, normalize(e.name)))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (exact) return exact;
  const candidates = exercises.filter((e) =>
    normalize(e.name)
      .split(' ')
      .some((w) => w.length >= 4 && tokens.has(singular(w))),
  );
  const levelRank = { beginner: 0, intermediate: 1, expert: 2 } as const;
  candidates.sort(
    (a, b) =>
      b.priority - a.priority ||
      levelRank[a.level] - levelRank[b.level] ||
      Number(a.equipment !== 'body only') - Number(b.equipment !== 'body only') ||
      a.name.length - b.name.length,
  );
  return candidates[0] ?? null;
}

/** Steps for a move in plain words, with what it works. */
export function exerciseAnswer(ex: Exercise, say: Say): string {
  const steps = ex.instructions.slice(0, 5).map((s, i) => `${i + 1}. ${s}`);
  const works = plainMuscles([...ex.primaryMuscles, ...ex.secondaryMuscles]);
  return (
    `**${ex.name}**` +
    (works ? say(`\nWorks: ${works}`, `\nKaam karta hai: ${works}`) : '') +
    (steps.length ? `\n\n${steps.join('\n')}` : '') +
    say(
      '\n\nGo slowly and stop if anything hurts sharply. Open it in the Train tab to see pictures.',
      '\n\nDheere karo, tez dard ho to ruk jao. Photo dekhne ke liye Train tab mein kholo.',
    )
  );
}
