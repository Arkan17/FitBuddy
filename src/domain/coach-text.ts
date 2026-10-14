/**
 * Text helpers for the offline coach: Hinglish spelling normalisation, small-typo tolerance
 * and a simple "is this Hinglish?" check. No network, no model.
 */

/** Common Hinglish spellings mapped to one form, so "kese", "kaisay" and "kaise" all match. */
const SPELLINGS: Record<string, string> = {
  kia: 'kya',
  kyaa: 'kya',
  kyu: 'kyun',
  kyon: 'kyun',
  kese: 'kaise',
  kaese: 'kaise',
  kaisay: 'kaise',
  kaisey: 'kaise',
  khaana: 'khana',
  khanaa: 'khana',
  khau: 'khaun',
  khaoon: 'khaun',
  khaon: 'khaun',
  khaaun: 'khaun',
  khaye: 'khaun',
  nai: 'nahi',
  nhi: 'nahi',
  nahin: 'nahi',
  nahii: 'nahi',
  mei: 'mein',
  mai: 'mein',
  kitni: 'kitna',
  kitne: 'kitna',
  karu: 'karun',
  karoon: 'karun',
  kru: 'karun',
  vajan: 'wajan',
  vazan: 'wajan',
  wazan: 'wajan',
  bhookh: 'bhook',
  bhuk: 'bhook',
  bhukh: 'bhook',
  neend: 'neend',
  nind: 'neend',
  paani: 'pani',
  panni: 'pani',
  gya: 'gaya',
  gayi: 'gaya',
  gyi: 'gaya',
  hua: 'hua',
  huwa: 'hua',
  raat: 'raat',
  rat: 'raat',
  mitha: 'meetha',
  meetha: 'meetha',
  mithai: 'mithai',
  roti: 'roti',
  chapati: 'roti',
  chawal: 'rice',
  chaawal: 'rice',
  dood: 'doodh',
  dudh: 'doodh',
  thakan: 'thaka',
  thaki: 'thaka',
  thak: 'thaka',
  workot: 'workout',
  wrkout: 'workout',
  exercize: 'exercise',
  excercise: 'exercise',
  protien: 'protein',
  protin: 'protein',
  protine: 'protein',
  calory: 'calorie',
  calories: 'calorie',
  kalori: 'calorie',
  callories: 'calorie',
};

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9ऀ-ॿ\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => SPELLINGS[t] ?? t)
    .join(' ');
}

/**
 * Edit distance where swapping two neighbouring letters counts as one typo ("motivatoin").
 * Capped: returns `max + 1` as soon as the distance is known to exceed `max`.
 */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/**
 * True when `keyword` appears in the normalised text: phrases must match whole words in order;
 * single long words also match with one typo ("motivatoin", "soreness" → "sorenes").
 */
export function hasKeyword(normalized: string, keyword: string): boolean {
  const k = normalize(keyword);
  if (k.includes(' ')) return ` ${normalized} `.includes(` ${k} `);
  const tokens = normalized.split(' ');
  if (tokens.includes(k)) return true;
  // Prefix match for word families: "stretch" → "stretching". Only for longer stems.
  if (k.length >= 5 && tokens.some((t) => t.startsWith(k))) return true;
  // One typo, same first letter ("weight" must not match "eight" or "height").
  return k.length >= 6 && tokens.some((t) => t.length >= k.length - 1 && t[0] === k[0] && editDistance(t, k, 1) <= 1);
}

/** Words that only appear in Hindi / Hinglish, never in English sentences. */
const HINGLISH_MARKERS = new Set([
  'kya',
  'kaise',
  'kyun',
  'nahi',
  'mein',
  'mujhe',
  'mera',
  'meri',
  'mere',
  'karun',
  'kitna',
  'aaj',
  'kal',
  'khana',
  'khaun',
  'hai',
  'hain',
  'hoon',
  'hu',
  'raha',
  'rahi',
  'gaya',
  'kar',
  'karna',
  'chahiye',
  'bhi',
  'thoda',
  'bahut',
  'bhook',
  'neend',
  'wajan',
  'yaar',
  'kuch',
  'abhi',
  'kab',
  'kaun',
  'kaunsa',
  'sakta',
  'sakti',
  'lagta',
  'lagti',
  'ho',
  'ji',
]);

export function isHinglish(normalized: string): boolean {
  return normalized.split(' ').filter((t) => HINGLISH_MARKERS.has(t)).length >= 1;
}

/** First "N days" / "N din" in the text, if any. */
export function daysMentioned(normalized: string): number | null {
  const m = normalized.match(/\b([2-7])\s*(day|days|din|baar|times)\b/);
  return m ? Number(m[1]) : null;
}
