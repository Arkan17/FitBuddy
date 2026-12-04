import type { Food } from '@/catalog/types';

import { CUSTOM_FOOD_PREFIX } from './foods';

/**
 * Rough calories and protein for a dish the user names, so nobody has to know nutrition numbers to
 * add their own food. Reads the name for known dishes (the catalogue plus common extras), adds up
 * combinations like "rajma chawal", and falls back to a typical serving of the kind of food it is.
 */

export type DishKind =
  | 'meal'
  | 'tiffin'
  | 'snack'
  | 'sweet'
  | 'drink'
  | 'protein'
  | 'light';

export const DISH_KINDS: {
  key: DishKind;
  label: string;
  kcal: number;
  proteinG: number;
}[] = [
  {
    key: 'meal',
    label: 'Full meal (roti/rice + sabzi)',
    kcal: 450,
    proteinG: 14,
  },
  { key: 'tiffin', label: 'Nashta / tiffin', kcal: 280, proteinG: 8 },
  { key: 'snack', label: 'Fried snack / namkeen', kcal: 260, proteinG: 5 },
  { key: 'sweet', label: 'Mithai / dessert', kcal: 300, proteinG: 5 },
  {
    key: 'protein',
    label: 'Egg / chicken / paneer dish',
    kcal: 280,
    proteinG: 20,
  },
  { key: 'drink', label: 'Drink / shake', kcal: 160, proteinG: 4 },
  { key: 'light', label: 'Fruit / salad', kcal: 90, proteinG: 2 },
];

export type PortionSize = 'small' | 'regular' | 'large';

export const PORTIONS: { key: PortionSize; label: string; factor: number }[] = [
  { key: 'small', label: 'Small', factor: 0.7 },
  { key: 'regular', label: 'Regular', factor: 1 },
  { key: 'large', label: 'Large', factor: 1.4 },
];

interface Known {
  /** Lower-case words or phrases that name it; the longest match in a name wins. */
  names: string[];
  label: string;
  kcal: number;
  proteinG: number;
  /** Already a restaurant-style portion, so "from outside" doesn't add oil again. */
  outside?: boolean;
}

/** Common dishes the catalogue doesn't carry, per typical serving. */
const EXTRAS: Known[] = [
  { names: ['aloo paratha'], label: 'Aloo paratha', kcal: 290, proteinG: 6 },
  {
    names: ['gobi paratha', 'mooli paratha', 'methi paratha'],
    label: 'Stuffed paratha',
    kcal: 260,
    proteinG: 6,
  },
  {
    names: ['paneer paratha'],
    label: 'Paneer paratha',
    kcal: 330,
    proteinG: 12,
  },
  { names: ['thepla'], label: 'Thepla', kcal: 120, proteinG: 3 },
  { names: ['puri', 'poori'], label: 'Puri', kcal: 100, proteinG: 2 },
  { names: ['bhatura', 'bhature'], label: 'Bhatura', kcal: 250, proteinG: 5 },
  { names: ['naan', 'kulcha'], label: 'Naan', kcal: 260, proteinG: 7 },
  { names: ['uttapam'], label: 'Uttapam', kcal: 220, proteinG: 6 },
  { names: ['medu vada', 'vada'], label: 'Medu vada', kcal: 140, proteinG: 4 },
  { names: ['dhokla', 'khandvi'], label: 'Dhokla', kcal: 160, proteinG: 6 },
  {
    names: ['pulao', 'jeera rice', 'fried rice'],
    label: 'Pulao / fried rice',
    kcal: 300,
    proteinG: 6,
  },
  {
    names: ['curd rice', 'dahi chawal'],
    label: 'Curd rice',
    kcal: 250,
    proteinG: 7,
  },
  {
    names: ['chowmein', 'noodles', 'hakka'],
    label: 'Noodles',
    kcal: 400,
    proteinG: 9,
    outside: true,
  },
  {
    names: ['pasta', 'macaroni'],
    label: 'Pasta',
    kcal: 420,
    proteinG: 12,
    outside: true,
  },
  {
    names: ['misal'],
    label: 'Misal pav',
    kcal: 480,
    proteinG: 15,
    outside: true,
  },
  {
    names: ['kachori'],
    label: 'Kachori',
    kcal: 280,
    proteinG: 5,
    outside: true,
  },
  {
    names: ['pakora', 'pakoda', 'bhajji', 'bonda'],
    label: 'Pakora',
    kcal: 250,
    proteinG: 5,
  },
  {
    names: ['frankie', 'shawarma', 'wrap'],
    label: 'Roll / wrap',
    kcal: 420,
    proteinG: 16,
    outside: true,
  },
  {
    names: ['egg curry', 'anda curry'],
    label: 'Egg curry',
    kcal: 220,
    proteinG: 13,
  },
  {
    names: ['biryani'],
    label: 'Biryani',
    kcal: 600,
    proteinG: 18,
    outside: true,
  },
  {
    names: ['momos', 'momo', 'dumplings'],
    label: 'Momos (6)',
    kcal: 310,
    proteinG: 12,
    outside: true,
  },
  {
    names: ['omelette', 'omelet', 'anda'],
    label: 'Omelette',
    kcal: 180,
    proteinG: 12,
  },
  {
    names: ['chicken tikka', 'tandoori chicken', 'grilled chicken'],
    label: 'Tandoori chicken',
    kcal: 280,
    proteinG: 30,
    outside: true,
  },
  {
    names: ['mutton', 'keema', 'goat'],
    label: 'Mutton curry',
    kcal: 330,
    proteinG: 22,
  },
  { names: ['chicken'], label: 'Chicken dish', kcal: 260, proteinG: 22 },
  {
    names: ['fish', 'prawn', 'prawns'],
    label: 'Fish dish',
    kcal: 220,
    proteinG: 20,
  },
  { names: ['tofu'], label: 'Tofu', kcal: 150, proteinG: 14 },
  { names: ['paneer'], label: 'Paneer dish', kcal: 280, proteinG: 14 },
  { names: ['aloo', 'potato'], label: 'Aloo sabzi', kcal: 170, proteinG: 3 },
  {
    names: ['sabzi', 'sabji', 'bhaji'],
    label: 'Sabzi',
    kcal: 130,
    proteinG: 3,
  },
  { names: ['kadhi'], label: 'Kadhi', kcal: 160, proteinG: 6 },
  { names: ['halwa', 'sheera'], label: 'Halwa', kcal: 300, proteinG: 4 },
  {
    names: ['kheer', 'payasam', 'phirni'],
    label: 'Kheer',
    kcal: 250,
    proteinG: 7,
  },
  {
    names: ['gulab jamun', 'jamun'],
    label: 'Gulab jamun (2)',
    kcal: 300,
    proteinG: 4,
  },
  {
    names: ['rasgulla', 'rasmalai'],
    label: 'Rasgulla (2)',
    kcal: 250,
    proteinG: 6,
  },
  { names: ['jalebi', 'imarti'], label: 'Jalebi', kcal: 300, proteinG: 2 },
  {
    names: ['ladoo', 'laddu', 'barfi', 'burfi', 'peda', 'mithai', 'kaju katli'],
    label: 'Mithai',
    kcal: 180,
    proteinG: 3,
  },
  {
    names: ['cake', 'pastry', 'brownie', 'muffin'],
    label: 'Cake / pastry',
    kcal: 350,
    proteinG: 5,
    outside: true,
  },
  { names: ['ice cream', 'kulfi'], label: 'Ice cream', kcal: 210, proteinG: 4 },
  {
    names: ['biscuit', 'biscuits', 'cookie', 'cookies', 'rusk'],
    label: 'Biscuits',
    kcal: 140,
    proteinG: 2,
  },
  {
    names: ['chips', 'namkeen', 'bhujia', 'mixture', 'kurkure'],
    label: 'Chips / namkeen',
    kcal: 270,
    proteinG: 4,
  },
  {
    names: ['bhel', 'sev puri', 'chaat', 'dahi puri'],
    label: 'Chaat',
    kcal: 280,
    proteinG: 6,
    outside: true,
  },
  { names: ['sandwich'], label: 'Sandwich', kcal: 300, proteinG: 9 },
  {
    names: ['burger'],
    label: 'Burger',
    kcal: 420,
    proteinG: 14,
    outside: true,
  },
  {
    names: ['pizza'],
    label: 'Pizza (2 slices)',
    kcal: 450,
    proteinG: 16,
    outside: true,
  },
  {
    names: ['fries', 'french fries'],
    label: 'French fries',
    kcal: 330,
    proteinG: 4,
    outside: true,
  },
  { names: ['coffee'], label: 'Coffee with milk', kcal: 90, proteinG: 3 },
  { names: ['juice'], label: 'Fruit juice', kcal: 120, proteinG: 1 },
  {
    names: ['coke', 'pepsi', 'soda', 'cold drink', 'soft drink'],
    label: 'Cold drink',
    kcal: 140,
    proteinG: 0,
  },
  {
    names: ['shake', 'milkshake', 'smoothie'],
    label: 'Milkshake',
    kcal: 300,
    proteinG: 9,
  },
  { names: ['lassi'], label: 'Lassi', kcal: 220, proteinG: 7 },
  {
    names: ['protein shake', 'whey'],
    label: 'Protein shake',
    kcal: 150,
    proteinG: 24,
  },
  {
    names: ['apple', 'orange', 'papaya', 'mango', 'guava', 'fruit'],
    label: 'Fruit',
    kcal: 80,
    proteinG: 1,
  },
  { names: ['chawal'], label: 'Rice', kcal: 195, proteinG: 4 },
  { names: ['bread', 'pav'], label: 'Bread', kcal: 150, proteinG: 5 },
  { names: ['egg', 'eggs'], label: 'Egg', kcal: 75, proteinG: 6 },
];

/** "Roti / chapati" → ["roti / chapati", "roti", "chapati"]; "Rice (cooked)" → ["rice (cooked)", "rice"]; plus the key. */
function namesOf(food: Food): string[] {
  const full = food.name.toLowerCase();
  const bare = full.replace(/\(.*?\)/g, ' ');
  const parts = bare.split(/[/+,]/).map(p => p.trim());
  // The key names the plain dish: "paratha" for "Plain paratha", "dosa" for "Plain dosa".
  return [
    ...new Set([full, bare.trim(), ...parts, food.key.replace(/_/g, ' ')]),
  ].filter(n => n.length >= 3);
}

const normalise = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;

/** Words that make a dish richer than the plain version. */
const RICH = /\b(butter|ghee|cheese|cream|fried|makhani|malai|tadka)\b/;

export interface FoodEstimate {
  kcal: number;
  proteinG: number;
  /** What the guess is built from, e.g. ["Rajma / chole", "Rice"], or a kind of food. */
  basis: string[];
  /** True when nothing in the name was recognised and the user's chosen kind was used. */
  fromKind: boolean;
}

/** Known dishes found in `name`, longest names first, without double-counting overlapping words. */
export function recogniseDish(
  name: string,
  foods: Food[],
): (Known & { count: number })[] {
  const known: Known[] = [
    ...EXTRAS,
    ...foods
      .filter(f => !f.key.startsWith(CUSTOM_FOOD_PREFIX))
      .map(f => ({
        names: namesOf(f),
        label: f.name,
        kcal: f.units[0].kcal,
        proteinG: f.units[0].proteinG,
        outside: f.category === 'outside',
      })),
  ];
  const candidates = known
    .flatMap(k => k.names.map(n => ({ n: normalise(n).trim(), k })))
    .filter(x => x.n.length >= 3)
    .sort((a, b) => b.n.length - a.n.length);

  let rest = normalise(name);
  const found: { k: Known; at: number; count: number }[] = [];
  for (const { n, k } of candidates) {
    if (found.length >= 3) break;
    const at = rest.indexOf(` ${n} `);
    if (at === -1) continue;
    // "2 roti", "3 idli": a small number right before the dish is how many.
    const qty = Number(rest.slice(0, at + 1).match(/(\d{1,2}) $/)?.[1]);
    if (!found.some(f => f.k === k))
      found.push({ k, at, count: qty >= 1 && qty <= 10 ? qty : 1 });
    // Blank out the matched words so "aloo paratha" isn't also counted as "paratha" or "aloo".
    rest = `${rest.slice(0, at)} ${' '.repeat(n.length)} ${rest.slice(
      at + n.length + 2,
    )}`;
  }
  // In the order the user wrote them.
  return found
    .sort((x, y) => x.at - y.at)
    .map(f => ({ ...f.k, count: f.count }));
}

/**
 * Per-serving estimate for a dish called `name`. `kind` is used only when the name isn't recognised;
 * with neither, there's no estimate. Food from outside gets a little more oil than home cooking.
 */
export function estimateFood({
  name,
  foods,
  kind,
  portion = 'regular',
  outside = false,
}: {
  name: string;
  foods: Food[];
  kind?: DishKind;
  portion?: PortionSize;
  outside?: boolean;
}): FoodEstimate | null {
  const found = name.trim().length >= 3 ? recogniseDish(name, foods) : [];
  const factor = PORTIONS.find(p => p.key === portion)!.factor;
  // Only words outside the recognised dish count: "paneer butter masala" is already rich.
  const leftover = found.reduce(
    (t, k) => k.names.reduce((u, n) => u.replace(normalise(n).trim(), ' '), t),
    normalise(name),
  );
  const richer = RICH.test(leftover) ? 1.2 : 1;

  let kcal: number;
  let proteinG: number;
  let basis: string[];
  let alreadyOutside: boolean;
  if (found.length) {
    kcal = found.reduce((t, k) => t + k.kcal * k.count, 0);
    proteinG = found.reduce((t, k) => t + k.proteinG * k.count, 0);
    basis = found.map(k => (k.count > 1 ? `${k.count} × ${k.label}` : k.label));
    alreadyOutside = found.every(k => k.outside);
  } else if (kind) {
    const k = DISH_KINDS.find(d => d.key === kind)!;
    kcal = k.kcal;
    proteinG = k.proteinG;
    basis = [k.label];
    alreadyOutside = false;
  } else {
    return null;
  }

  const oil = outside && !alreadyOutside ? 1.2 : 1;
  return {
    kcal: Math.round((kcal * factor * richer * oil) / 5) * 5,
    proteinG: Math.round(proteinG * factor * 2) / 2,
    basis,
    fromKind: !found.length,
  };
}
