import type { Exercise, Food } from '@/catalog/types';

import { asksForNumbers, asksHowTo, exerciseAnswer, findExercise, findFood, foodAnswer } from './coach-lookup';
import { daysMentioned, hasKeyword, isHinglish, normalize } from './coach-text';
import type { Profile } from './profile';

export interface CoachProposal {
  type: 'adjust_calories' | 'adjust_workout_days' | 'swap_food';
  title: string;
  description: string;
  applyText: string;
  payload: Record<string, unknown>;
}

export interface CoachAnswer {
  message: string;
  proposal?: CoachProposal;
  /** Follow-up questions to offer as one-tap chips, e.g. when the question wasn't understood. */
  suggestions?: string[];
}

/** Today's numbers, so answers can use the user's own plan instead of generic advice. All optional. */
export interface CoachContext {
  hour?: number;
  targets?: { kcal: number; proteinG: number };
  eaten?: { kcal: number; proteinG: number };
  /** Food still to eat today, by meal, e.g. { meal: 'Dinner', foods: ['2 × Roti', '1 × Dal'] }. */
  pending?: { meal: string; foods: string[] }[];
  /** Protein boosts, household foods first, e.g. "Dal (1 katori) +7 g". */
  proteinIdeas?: string[];
  workout?: { title: string; recovery: boolean; doneToday: boolean; minutes: number; exercises: string[] };
  waterGlasses?: number;
  streakDays?: number;
  activeDaysThisWeek?: number;
  /** Weight trend from weigh-ins; null when there isn't enough data. */
  weightKgPerWeek?: number | null;
  /** The catalogue, so "protein in paneer?" and "how to do a squat?" get real answers. */
  foods?: Food[];
  exercises?: Exercise[];
}

export const COMMON_PROMPTS = [
  'Aaj dinner mein kya khaun?',
  'How do I get more protein at home?',
  'Pet ki charbi kaise kam karun?',
  'Weight kam nahi ho raha',
  'Aaj gym nahi gaya, ab kya?',
  'Shaadi / Festival food guide 🎉',
  'How do I eat well during Navratri vrat?',
  'What should I eat before my workout?',
  'Make my workout 4 days a week',
];

/** The same starter questions in plain English, shown when the coach is set to English. */
export const COMMON_PROMPTS_EN = [
  'What should I eat for dinner?',
  'How do I get more protein at home?',
  'How do I lose belly fat?',
  'My weight is stuck',
  'I missed my workout today',
  'Wedding & festival food guide 🎉',
  'How do I eat well during Navratri vrat?',
  'What should I eat before my workout?',
  'Make my workout 4 days a week',
];

/** Symptoms that must never get a fitness tip. Checked before every other rule. */
const RED_FLAGS = [
  /\bchest\b.*\b(pain|hurt|tight|pressure|heavy|dard)/,
  /\b(pain|tightness|pressure)\b.*\b(chest|heart)\b/,
  /\bheart\b.*\b(pain|racing|pounding|attack|skip)/,
  /\bseene?\b.*\bdard\b|\bdil\b.*\b(dard|ghabra)/,
  /\bfaint|passed out|black(ed)? ?out|\bdizz|chakkar/,
  /breathless|can'?t breathe|short(ness)? of breath|\bsaans\b.*\b(phool|nahi|ruk)/,
  /palpitation|\bnumb(ness)?\b/,
];

export const RED_FLAG_MESSAGE =
  '⚠️ Please stop exercising now and rest. Chest pain or tightness, fainting, dizziness, trouble breathing, a racing heartbeat or sudden numbness need a doctor, not a fitness tip.\n\n' +
  '• If it is severe or not settling, call 112 or go to the nearest emergency room right away.\n' +
  '• Otherwise, see a doctor before your next workout and tell them what happened.\n\n' +
  'Seene mein dard, chakkar ya saans ki dikkat ho to exercise turant rokein aur doctor ko dikhayein.\n\n' +
  'I will keep your plan on hold until you feel ready. Your health comes first.';

interface Args {
  profile: Profile;
  ctx: CoachContext;
  q: string;
  /** Picks the English or Hinglish version, matching how the user wrote. */
  say: (en: string, hi: string) => string;
}

interface Intent {
  id: string;
  keywords: string[];
  answer: (a: Args) => CoachAnswer;
}

const msg = (message: string): CoachAnswer => ({ message });
const bullets = (lines: string[]) => lines.map((l) => `• ${l}`).join('\n');

/** "820 of 1,900 kcal and 45 of 95 g protein so far", when the numbers are known. */
function todaySoFar({ ctx, say }: Args): string | null {
  if (!ctx.targets || !ctx.eaten) return null;
  const k = Math.round(ctx.eaten.kcal);
  const p = Math.round(ctx.eaten.proteinG);
  return say(
    `So far today: about ${k} of ${ctx.targets.kcal} kcal and ${p} of ${ctx.targets.proteinG} g protein.`,
    `Aaj ab tak: lagbhag ${k} / ${ctx.targets.kcal} kcal aur ${p} / ${ctx.targets.proteinG} g protein.`,
  );
}

function pendingLine({ ctx, say }: Args): string | null {
  const next = ctx.pending?.find((p) => p.foods.length);
  if (!next) return null;
  return say(`Still on your plan — **${next.meal}**: ${next.foods.join(', ')}.`, `Plan mein abhi baaki — **${next.meal}**: ${next.foods.join(', ')}.`);
}

const INTENTS: Intent[] = [
  {
    id: 'fasting',
    keywords: ['vrat', 'upvas', 'navratri', 'ramadan', 'ramzan', 'roza', 'ekadashi', 'karva', 'fasting', 'sehri', 'iftar'],
    answer: ({ say }) =>
      msg(
        say(
          'You can keep training and eating well while you fast! Turn on **Vrat & roza mode** in the Food tab and FitBuddy will:\n\n' +
            bullets([
              'Plan phalahar meals (sabudana, kuttu, samak, dahi, makhana) for vrat days — or sehri and iftar for roza.',
              'Keep calories gentle so fasting and dieting don’t stack up.',
              'Make workouts lighter, and turn nirjala days into rest days.',
            ]) +
            '\n\nFasting with diabetes or BP medicine, or while pregnant? Please check with your doctor first.',
          'Vrat mein bhi achha khana aur workout dono ho sakta hai! Food tab mein **Vrat & roza mode** on karo, FitBuddy:\n\n' +
            bullets([
              'Vrat ke din phalahar plan karega (sabudana, kuttu, samak, dahi, makhana) — roza mein sehri aur iftar.',
              'Calories halki rakhega, taaki vrat aur diet dono ek saath bhaari na padein.',
              'Workout halka karega, aur nirjala vrat mein rest day.',
            ]) +
            '\n\nDiabetes/BP ki dawai ya pregnancy ho to vrat se pehle doctor se zaroor poochein.',
        ),
      ),
  },
  {
    id: 'schedule',
    keywords: ['days a week', 'days per week', 'din workout', 'hafte mein', 'week mein', 'schedule', 'change days'],
    answer: ({ q, profile, say }) => {
      const days = daysMentioned(q);
      if (!days || days === profile.daysPerWeek || days > 6) {
        return msg(
          say(
            `You’re on **${profile.daysPerWeek} training days** a week. Tell me a number between 2 and 6 (e.g. “make it 3 days a week”) and I’ll set it up — or change it any time in Settings.`,
            `Abhi aapka plan **${profile.daysPerWeek} din** ka hai. 2 se 6 ke beech number bolo (jaise “3 din kar do”), main set kar dunga — ya Settings mein khud badlo.`,
          ),
        );
      }
      return {
        message: say(
          `Consistency beats intensity! I can change your plan to ${days} training days a week, with rest days in between.`,
          `Consistency sabse zaroori hai! Main aapka plan ${days} din/hafte ka kar sakta hoon, beech mein rest ke saath.`,
        ),
        proposal: {
          type: 'adjust_workout_days',
          title: say(`Switch to ${days} training days / week`, `${days} din/hafte workout`),
          description: say('Your sessions, rest days and workout alarm will update.', 'Sessions, rest days aur workout alarm update ho jayenge.'),
          applyText: say(`Update to ${days} days`, `${days} din kar do`),
          payload: { daysPerWeek: days },
        },
      };
    },
  },
  {
    id: 'supplements',
    keywords: ['whey', 'protein powder', 'supplement', 'creatine', 'fat burner', 'mass gainer', 'pre workout powder', 'bcaa'],
    answer: ({ say }) =>
      msg(
        say(
          'Honest answer: you don’t need supplements to get results. Home food covers it:\n\n' +
            bullets([
              'Protein: dal, chana, sprouts, soya, dahi, paneer, eggs — spread across meals.',
              '“Fat burners” don’t burn fat and some are unsafe. Skip them.',
              'If you still want whey or creatine, check with a doctor first (especially with kidney, BP or other conditions) and buy only from a trusted brand.',
            ]) +
            '\n\nFitBuddy will never push supplements on you.',
          'Seedhi baat: results ke liye supplements zaroori nahi hain. Ghar ka khana kaafi hai:\n\n' +
            bullets([
              'Protein: dal, chana, sprouts, soya, dahi, paneer, ande — har meal mein thoda.',
              '“Fat burner” fat nahi jalate, aur kuch nuksaan bhi karte hain. Inse bacho.',
              'Phir bhi whey ya creatine lena hai to pehle doctor se poocho (kidney, BP ya koi aur problem ho to khaas kar), aur sirf bharosemand brand lo.',
            ]) +
            '\n\nFitBuddy kabhi supplement nahi bechega.',
        ),
      ),
  },
  {
    id: 'outside_food',
    keywords: ['bahar', 'outside', 'restaurant', 'hotel', 'swiggy', 'zomato', 'ordered', 'order kiya', 'pizza', 'burger', 'samosa', 'momos', 'chole bhature', 'street food', 'dhaba'],
    answer: (a) => {
      const { say } = a;
      const so = todaySoFar(a);
      return msg(
        say(
          'Eating out is fine — one meal doesn’t undo a week. Smarter picks:\n\n' +
            bullets([
              'Tandoori / grilled over fried: paneer tikka, tandoori roti, dal, chana, rajma.',
              'Ask for less oil and butter; skip the extra naan or second plate of rice.',
              'Fill half the plate with salad or sabzi first.',
              'Momos: steamed, not fried. Pizza: thin crust, 2 slices + salad.',
            ]) +
            `\n\n${so ? `${so} ` : ''}Keep the next meal simple and home-cooked — no need to skip it.`,
          'Kabhi kabhi bahar khana bilkul theek hai — ek meal se hafte ki mehnat kharab nahi hoti. Better choice:\n\n' +
            bullets([
              'Fried ki jagah tandoori/grilled: paneer tikka, tandoori roti, dal, chana, rajma.',
              'Kam tel aur butter bolo; extra naan ya doosri plate chawal mat lo.',
              'Plate ka aadha hissa pehle salad ya sabzi se bharo.',
              'Momos steamed lo, fried nahi. Pizza: thin crust, 2 slice + salad.',
            ]) +
            `\n\n${so ? `${so} ` : ''}Agla meal ghar ka simple khana — skip mat karna.`,
        ),
      );
    },
  },
  {
    id: 'sweets',
    keywords: ['meetha', 'mithai', 'sweet', 'sweets', 'craving', 'chocolate', 'ice cream', 'dessert', 'cheeni', 'sugar craving', 'gulab jamun', 'jalebi', 'cheat'],
    answer: ({ say }) =>
      msg(
        say(
          'Cravings are normal — banning sweets usually backfires. Try:\n\n' +
            bullets([
              'Have a small piece right after a meal, not on an empty stomach.',
              'Eat it slowly, sitting down — then move on, no guilt.',
              'Lighter swaps: fruit with dahi, a few dates, roasted makhana with a pinch of jaggery.',
              'Constant cravings often mean too little protein or sleep — check those first.',
            ]),
          'Meetha khane ka mann hona normal hai — poori tarah band karoge to ulta zyada khaoge. Try karo:\n\n' +
            bullets([
              'Khane ke turant baad chhota sa piece lo, khaali pet nahi.',
              'Baith ke dheere khao — phir aage badho, guilt nahi.',
              'Halke options: dahi ke saath fruit, 2–3 khajoor, gud ke saath roasted makhana.',
              'Baar baar craving ho to aksar protein ya neend kam hoti hai — pehle wo theek karo.',
            ]),
        ),
      ),
  },
  {
    id: 'alcohol',
    keywords: ['alcohol', 'daaru', 'daru', 'beer', 'whisky', 'vodka', 'wine', 'drinks party'],
    answer: ({ say }) =>
      msg(
        say(
          'Alcohol adds calories you don’t feel, makes you hungrier and hurts sleep and recovery. If you do drink: fewer drinks, water between each, skip fried snacks, and never with medicines that warn against it. Your progress is faster without it.',
          'Daaru mein calories bahut hoti hain, bhook badhti hai aur neend aur recovery kharab hoti hai. Agar peete ho to: kam drinks, har drink ke beech paani, fried snacks nahi, aur jin dawaiyon ke saath mana hai unke saath bilkul nahi. Iske bina progress jaldi hoti hai.',
        ),
      ),
  },
  {
    id: 'belly_fat',
    keywords: ['pet kam', 'pet ki charbi', 'charbi', 'belly', 'tummy', 'stomach fat', 'love handles', 'thigh fat', 'arm fat', 'face fat', 'double chin', 'spot reduction', 'fat kam'],
    answer: ({ profile, say }) =>
      msg(
        say(
          'You can’t burn fat from one spot with crunches — the body loses fat all over, and the belly is often last to go. What actually works:\n\n' +
            bullets([
              'A steady, gentle calorie deficit (your plan already does this).',
              'Strength training 3×/week — muscle raises what you burn all day.',
              'Daily 20–30 min walk, especially after meals.',
              'Protein at every meal, and 7–8 hours of sleep (poor sleep stores belly fat).',
            ]) +
            `\n\n${profile.focusAreas.length ? 'Your focus-area exercises are already in your plan to tone the muscles underneath.' : 'Add a focus area in Settings to tone the muscles underneath.'} Give it 8–12 weeks — measure your waist, not just the scale.`,
          'Sirf crunches se pet ki charbi kam nahi hoti — body poore sharir se fat ghatati hai, aur pet aksar sabse aakhir mein jaata hai. Jo sach mein kaam karta hai:\n\n' +
            bullets([
              'Roz thoda calorie deficit (aapka plan ye pehle se karta hai).',
              'Hafte mein 3 baar strength training — muscle se din bhar zyada calorie jalti hai.',
              'Roz 20–30 min walk, khaas kar khane ke baad.',
              'Har meal mein protein, aur 7–8 ghante neend (kam neend se pet par charbi badhti hai).',
            ]) +
            `\n\n${profile.focusAreas.length ? 'Aapke focus area ki exercises plan mein pehle se hain.' : 'Settings mein focus area chuno, us hisse ki exercises jud jayengi.'} 8–12 hafte do — sirf weight nahi, kamar ka naap bhi lo.`,
        ),
      ),
  },
  {
    id: 'plateau',
    keywords: ['plateau', 'stuck', 'not losing', 'weight kam nahi', 'wajan kam nahi', 'no progress', 'same weight', 'not changing', 'ruk gaya', 'kam nahi ho raha'],
    answer: ({ ctx, say, profile }) => {
      const r = ctx.weightKgPerWeek;
      const trend =
        r === undefined || r === null
          ? say('We don’t have enough weigh-ins yet to read a trend — weigh in 2× a week, same time, before breakfast.', 'Trend samajhne ke liye abhi weigh-ins kam hain — hafte mein 2 baar, same time, naashte se pehle weight lo.')
          : say(`Your trend is **${r > 0 ? '+' : ''}${r} kg/week**.`, `Aapka trend **${r > 0 ? '+' : ''}${r} kg/hafta** hai.`);
      const ed = profile.safety.eatingDisorderHistory;
      return msg(
        say(
          `${trend}\n\nThe scale often stalls for 1–3 weeks even while fat is going — water, salt, stress and periods hide it.\n\n` +
            bullets([
              'Do your **weekly check-in** on the Today tab — it reads your trend and suggests a small, safe change.',
              'Check the basics: daily walk, protein at each meal, 7+ hours sleep, weekend snacking.',
              'Measure your waist — it often drops before the scale does.',
            ]) +
            (ed ? '\n\nPlease don’t cut food further on your own — talk to your doctor or dietitian if you’re worried.' : ''),
          `${trend}\n\nFat ghat raha ho tab bhi weighing scale 1–3 hafte ruk sakta hai — paani, namak, stress aur periods ise chhupa dete hain.\n\n` +
            bullets([
              'Today tab par **weekly check-in** karo — wo aapka trend dekh ke chhota, safe badlav suggest karega.',
              'Basics check karo: roz walk, har meal mein protein, 7+ ghante neend, weekend ki snacking.',
              'Kamar ka naap lo — aksar scale se pehle wo kam hota hai.',
            ]) +
            (ed ? '\n\nKhud se khana aur kam mat karna — chinta ho to doctor ya dietitian se baat karo.' : ''),
        ),
      );
    },
  },
  {
    id: 'scale_up',
    keywords: ['weight badh', 'wajan badh', 'gained weight', 'weight increased', 'weight went up', 'scale went up', 'heavier', 'weight up'],
    answer: ({ say }) =>
      msg(
        say(
          'Don’t panic — a jump of 0.5–1.5 kg overnight is almost always water, not fat:\n\n' +
            bullets([
              'A salty or late dinner, more carbs, a new workout (muscles hold water), periods, constipation or poor sleep.',
              'Real fat gain needs thousands of extra calories over days.',
              'Look at the weekly trend, not one day. Keep going with your plan.',
            ]),
          'Ghabrao mat — ek raat mein 0.5–1.5 kg badhna lagbhag hamesha paani hota hai, fat nahi:\n\n' +
            bullets([
              'Namkeen ya der raat ka khana, zyada carbs, naya workout (muscles paani rokti hain), periods, kabz ya kam neend.',
              'Asli fat badhne ke liye kai din tak hazaaron extra calories chahiye.',
              'Ek din nahi, hafte ka trend dekho. Plan continue karo.',
            ]),
        ),
      ),
  },
  {
    id: 'missed_workout',
    keywords: ['missed', 'miss ho', 'skip workout', 'skipped workout', 'skip gym', 'nahi gaya', 'nahi kiya', 'nahi ki', 'gym nahi', 'workout nahi', 'chhut gaya', 'break ho gaya', 'lost streak'],
    answer: ({ ctx, say }) => {
      const w = ctx.workout;
      const next = w
        ? w.recovery
          ? say('Today is a recovery day — a 20-minute walk is a perfect restart.', 'Aaj recovery day hai — 20 minute walk se dobara shuru karna perfect hai.')
          : say(`Your next session is ready: **${w.title}** (about ${w.minutes} min).`, `Agla session ready hai: **${w.title}** (about ${w.minutes} min).`)
        : '';
      return msg(
        say(
          `No guilt — missing a day is part of every real routine. In FitBuddy missed sessions never pile up: you simply continue with the next one, and your streak forgives a rest day each week.\n\n${next}\n\nShort on energy? Do just the first two exercises. Showing up beats being perfect.`,
          `Koi baat nahi — kabhi kabhi miss hona har asli routine ka hissa hai. FitBuddy mein chhute hue sessions jama nahi hote: bas agla session karo, aur streak hafte mein ek rest day maaf karta hai.\n\n${next}\n\nEnergy kam hai? Sirf pehli do exercises karo. Perfect hone se zyada zaroori hai roz aana.`,
        ),
      );
    },
  },
  {
    id: 'no_time',
    keywords: ['no time', 'time nahi', 'busy', 'samay nahi', '10 minute', '10 min', 'quick workout', 'short workout', 'jaldi'],
    answer: ({ ctx, say }) => {
      const moves = ctx.workout && !ctx.workout.recovery && ctx.workout.exercises.length ? ctx.workout.exercises.slice(0, 3) : null;
      const list = moves
        ? bullets(moves.map((m) => say(`${m} — 40 s on, 20 s rest`, `${m} — 40 sec karo, 20 sec aaram`)))
        : bullets(
            say('Squats|Incline push-ups (hands on a bed or table)|Plank|Glute bridge', 'Squats|Incline push-ups (haath bed ya table par)|Plank|Glute bridge')
              .split('|')
              .map((m) => say(`${m} — 40 s on, 20 s rest`, `${m} — 40 sec karo, 20 sec aaram`)),
          );
      return msg(
        say(
          `10 minutes still counts! Do 3 rounds:\n\n${list}\n\nThen tick the workout as done — short sessions keep the habit alive.`,
          `10 minute bhi kaafi hain! 3 round karo:\n\n${list}\n\nPhir workout done tick karo — chhote session se aadat bani rehti hai.`,
        ),
      );
    },
  },
  {
    id: 'todays_workout',
    keywords: ['aaj ka workout', 'todays workout', 'today workout', 'what workout', 'which exercise', 'kaunsi exercise', 'kya exercise', 'aaj kya karun', 'my workout'],
    answer: ({ ctx, say }) => {
      const w = ctx.workout;
      if (!w) return msg(say('Open the Train tab to see today’s session.', 'Aaj ka session Train tab mein dekho.'));
      if (w.doneToday) return msg(say(`You’ve already done **${w.title}** today. Nicely done — rest and eat well.`, `Aaj **${w.title}** ho chuka hai. Shabaash — ab aaram aur achha khana.`));
      return msg(
        say(
          `Today: **${w.title}** (about ${w.minutes} min)\n\n${bullets(w.exercises)}\n\nStart it from the Train tab — the guided player shows what you did last time and what to aim for.`,
          `Aaj: **${w.title}** (about ${w.minutes} min)\n\n${bullets(w.exercises)}\n\nTrain tab se shuru karo — guided player pichhli baar ka record aur aaj ka target dikhayega.`,
        ),
      );
    },
  },
  {
    id: 'sore',
    keywords: ['sore', 'soreness', 'doms', 'pain', 'body pain', 'badan dard', 'dard', 'akdan', 'stiff', 'rest day', 'tired', 'thaka', 'hurt'],
    answer: ({ say }) =>
      msg(
        say(
          'Mild muscle stiffness (DOMS) 24–48 hours after exercising is completely normal as your muscles adapt! Here is what helps most:\n\n' +
            '1. **Active recovery:** A light 15-20 min walk or gentle stretching improves blood flow.\n' +
            '2. **Sleep:** Aim for 7–8 hours; that is when recovery actually happens.\n' +
            '3. **Hydration & food:** Keep up your water and adequate protein.\n\n' +
            '⚠️ If you feel sharp joint pain (knees, lower back, shoulder), do not push through it. Take a rest day or do low-impact movement.',
          'Exercise ke 24–48 ghante baad muscles mein halka dard (DOMS) bilkul normal hai — body strong ho rahi hai! Isme madad karta hai:\n\n' +
            '1. **Halki movement:** 15–20 min walk ya stretching se khoon ka daura badhta hai.\n' +
            '2. **Neend:** 7–8 ghante — recovery tabhi hoti hai.\n' +
            '3. **Paani aur protein:** dono poore rakho.\n\n' +
            '⚠️ Joints mein tez dard (ghutne, kamar, kandha) ho to zabardasti mat karo. Rest lo ya halki movement karo.',
        ),
      ),
  },
  {
    id: 'pre_post',
    keywords: ['pre workout', 'before workout', 'after workout', 'post workout', 'workout se pehle', 'workout ke baad', 'gym se pehle', 'gym ke baad', 'exercise se pehle', 'exercise ke baad'],
    answer: ({ say }) =>
      msg(
        say(
          '30–60 minutes before training, keep it simple and easy to digest:\n' +
            bullets(['1 banana or a couple of dates', '1 slice of toast with a thin spread of peanut butter', 'A small cup of black coffee or warm water']) +
            '\n\nAfter training, have your regular scheduled home meal within 1–2 hours containing protein (dal, curd, eggs, or paneer) and carbs to replenish glycogen.',
          'Workout se 30–60 minute pehle kuch halka aur aasaani se pachne wala:\n' +
            bullets(['1 banana ya 2 khajoor', 'Peanut butter ke saath 1 toast', 'Chhota cup black coffee ya garam paani']) +
            '\n\nWorkout ke 1–2 ghante ke andar apna normal ghar ka khana lo — protein (dal, dahi, anda ya paneer) aur roti/chawal ke saath.',
        ),
      ),
  },
  {
    id: 'protein',
    keywords: ['protein', 'paneer', 'soya', 'sattu', 'eggs', 'anda', 'chana', 'muscle food'],
    answer: (a) => {
      const { profile, ctx, say } = a;
      const veg = profile.dietType === 'vegetarian';
      const vegan = profile.dietType === 'vegan';
      const list = vegan
        ? say(
            bullets(['Sattu drink (salty with jeera & lemon) or roasted chana.', 'Soya chunks or tofu in your everyday sabzi.', 'Sprouted moong, kala chana chaat.', 'Peanut-flaxseed chutney or roasted seeds as toppers.']),
            bullets(['Sattu drink (jeera aur nimbu ke saath) ya bhuna chana.', 'Roz ki sabzi mein soya chunks ya tofu.', 'Ankurit moong, kala chana chaat.', 'Mungfali-alsi ki chutney ya bhune beej.']),
          )
        : veg
          ? say(
              bullets([
                'Sattu (roasted gram flour) — 20-25g protein per 100g, affordable & easy in water or chaas.',
                'Roasted chana (snack) — keeps you full and packs fiber + protein.',
                'Curd / Dahi or homemade Paneer — 1 katori provides around 6-10g.',
                'Soya chunks — up to 50g protein per 100g dry weight; perfect in sabzi or pulao.',
                'Moong dal / sprouted legumes — combine with roti or rice for complete amino acids.',
              ]),
              bullets([
                'Sattu — 100 g mein 20–25 g protein, sasta hai, paani ya chaas mein ghol lo.',
                'Bhuna chana — pet bhara rakhta hai, fiber + protein.',
                'Dahi ya ghar ka paneer — 1 katori mein lagbhag 6–10 g.',
                'Soya chunks — 100 g sukhe mein ~50 g protein; sabzi ya pulao mein daalo.',
                'Moong dal / sprouts — roti ya chawal ke saath poora protein milta hai.',
              ]),
            )
          : say(
              bullets([
                'Boiled or bhurji whole eggs (about 6-7g protein per egg).',
                'Sattu drink or roasted chana for easy snacking.',
                'Dahi / curd or paneer with your lunch or dinner.',
                'Dal + rice / roti combination (cereal-legume pairing creates complete protein).',
                ...(profile.dietType === 'non_vegetarian' ? ['Simple home-cooked chicken or fish curry if it fits your household routine.'] : []),
              ]),
              bullets([
                'Ubla anda ya bhurji (1 ande mein 6–7 g protein).',
                'Sattu drink ya bhuna chana snack mein.',
                'Lunch ya dinner ke saath dahi ya paneer.',
                'Dal + chawal/roti (saath mein poora protein).',
                ...(profile.dietType === 'non_vegetarian' ? ['Ghar ka chicken ya fish curry, agar ghar mein banta hai.'] : []),
              ]),
            );
      const gap = ctx.targets && ctx.eaten ? Math.round(ctx.targets.proteinG - ctx.eaten.proteinG) : null;
      const today =
        gap !== null && gap > 0
          ? say(`\n\n**Today you still need about ${gap} g.**`, `\n\n**Aaj abhi lagbhag ${gap} g aur chahiye.**`) +
            (ctx.proteinIdeas?.length ? say(` Easiest from your kitchen:\n${bullets(ctx.proteinIdeas)}`, ` Aapki rasoi se sabse aasaan:\n${bullets(ctx.proteinIdeas)}`) : '')
          : gap !== null
            ? say('\n\n✅ You’ve hit your protein for today. Great job!', '\n\n✅ Aaj ka protein poora ho gaya. Shabaash!')
            : '';
      return msg(
        say(`You don’t need whey powders to start. Great home-friendly protein sources:\n\n${list}`, `Shuru karne ke liye whey powder ki zaroorat nahi. Ghar ke achhe protein sources:\n\n${list}`) + today,
      );
    },
  },
  {
    id: 'what_to_eat',
    keywords: ['kya khaun', 'kya khana', 'what to eat', 'what should i eat', 'what can i eat', 'dinner mein', 'lunch mein', 'nashte mein', 'breakfast mein', 'bhook', 'hungry', 'snack', 'khane mein'],
    answer: (a) => {
      const { ctx, say } = a;
      const hour = ctx.hour ?? 12;
      const so = todaySoFar(a);
      const pend = pendingLine(a);
      const left = ctx.targets && ctx.eaten ? ctx.targets.kcal - ctx.eaten.kcal : null;
      const proteinShort = ctx.targets && ctx.eaten ? ctx.targets.proteinG - ctx.eaten.proteinG > 15 : false;
      const late = hour >= 21;
      const tips = [
        proteinShort ? say('Make protein the star: dal, dahi, paneer, chana or eggs.', 'Protein ko pehle rakho: dal, dahi, paneer, chana ya anda.') : null,
        left !== null && left < 250
          ? say('You’re close to your target — keep it light: sabzi, salad, dahi or a bowl of dal.', 'Aap target ke kareeb ho — halka rakho: sabzi, salad, dahi ya ek katori dal.')
          : null,
        late ? say('It’s late — a smaller, simple plate and an early night.', 'Der ho gayi hai — chhoti, simple plate aur jaldi sona.') : null,
        say('Half plate sabzi/salad, a quarter protein, a quarter roti or rice.', 'Aadhi plate sabzi/salad, chauthai protein, chauthai roti ya chawal.'),
      ].filter((t): t is string => !!t);
      return msg([pend, so, bullets(tips)].filter(Boolean).join('\n\n'));
    },
  },
  {
    id: 'calories_left',
    keywords: ['calorie left', 'kitni calorie', 'calorie bachi', 'how many calorie', 'calorie kitna', 'my calorie', 'target kitna', 'remaining'],
    answer: (a) => {
      const { ctx, say, profile } = a;
      if (profile.safety.eatingDisorderHistory) {
        return msg(
          say(
            'Let’s keep the focus on regular, balanced meals rather than numbers. Tick your meals on the Food tab — your plan already takes care of the amounts.',
            'Numbers se zyada regular, balanced khane par dhyan dete hain. Food tab mein meals tick karte raho — matra ka dhyan plan khud rakhta hai.',
          ),
        );
      }
      if (!ctx.targets || !ctx.eaten) return msg(say('Your daily target and what you’ve eaten are on the Today tab.', 'Aaj ka target aur kitna khaya, Today tab par dikhta hai.'));
      const left = Math.round(ctx.targets.kcal - ctx.eaten.kcal);
      return msg(
        [
          todaySoFar(a),
          left > 0 ? say(`About **${left} kcal** left today.`, `Aaj lagbhag **${left} kcal** baaki hain.`) : say('You’ve reached today’s target — any extra is fine occasionally; keep the rest of the day light.', 'Aaj ka target poora ho gaya — kabhi kabhi thoda zyada chalta hai; baaki din halka rakho.'),
          pendingLine(a),
          say('These are estimates from typical home portions.', 'Ye ghar ke aam portions ke hisaab se andaza hai.'),
        ]
          .filter(Boolean)
          .join('\n\n'),
      );
    },
  },
  {
    id: 'rice',
    keywords: ['rice', 'roti', 'carb', 'carbs', 'fat loss', 'weight loss', 'lose weight', 'chawal'],
    answer: ({ say }) =>
      msg(
        say(
          'You definitely DO NOT need to give up rice or roti!\n\n' +
            bullets([
              '1 katori cooked rice and 1 medium roti have roughly similar calories (approx 80–100 kcal each).',
              'What matters is total daily balance and portion control.',
              'Tip: Fill half your plate with sabzi / salad first, 1/4 with dal / protein, and 1/4 with rice or roti. You stay full longer without feeling deprived.',
            ]),
          'Chawal ya roti chhodne ki bilkul zaroorat nahi!\n\n' +
            bullets([
              'Chhoti katori chawal aur 1 roti mein lagbhag barabar calories hoti hain (80–100 kcal).',
              'Zaroori hai poore din ka balance aur portion.',
              'Tip: aadhi plate sabzi/salad, chauthai dal/protein, chauthai chawal ya roti. Pet bhara rahega, mann bhi.',
            ]),
        ),
      ),
  },
  {
    id: 'water',
    keywords: ['water', 'pani', 'hydration', 'drink', 'glass'],
    answer: ({ profile, ctx, say }) => {
      const liters = Math.max(2.5, Math.round(profile.weightKg * 0.035 * 10) / 10);
      const now =
        ctx.waterGlasses !== undefined
          ? say(`\n\nToday so far: **${ctx.waterGlasses} glasses**.`, `\n\nAaj ab tak: **${ctx.waterGlasses} glass**.`)
          : '';
      return msg(
        say(
          `For your weight (${profile.weightKg} kg), aim for approximately **${liters} liters** (around 8–10 glasses) of water daily.\n\n` +
            bullets(['Start your morning with 1–2 glasses before chai/coffee.', 'Drink a glass 30 minutes before major meals.', 'Plain water, chaas, or lemon water all count toward your hydration!']),
          `Aapke weight (${profile.weightKg} kg) ke hisaab se roz lagbhag **${liters} litre** (8–10 glass) paani piyo.\n\n` +
            bullets(['Subah chai/coffee se pehle 1–2 glass.', 'Bade meal se 30 minute pehle ek glass.', 'Saada paani, chaas, nimbu paani — sab gina jaata hai!']),
        ) + now,
      );
    },
  },
  {
    id: 'sleep',
    keywords: ['sleep', 'neend', 'insomnia', 'sona', 'so nahi', 'late night', 'raat ko'],
    answer: ({ profile, say }) =>
      msg(
        say(
          `Sleep is when fat loss and muscle repair happen — short sleep makes you hungrier the next day. Your plan says bed by **${profile.sleepTime}**, up at **${profile.wakeTime}**.\n\n` +
            bullets(['Same bedtime every day, even weekends.', 'Phone away 30 minutes before bed; dim lights.', 'No chai or coffee after 4 pm.', 'A light dinner 2–3 hours before sleep.']),
          `Neend mein hi fat ghatta hai aur muscles bante hain — kam neend se agle din bhook zyada lagti hai. Aapka plan: **${profile.sleepTime}** tak bistar, **${profile.wakeTime}** par uthna.\n\n` +
            bullets(['Roz same time sona, weekend par bhi.', 'Sone se 30 minute pehle phone door, light dheemi.', '4 baje ke baad chai/coffee nahi.', 'Sone se 2–3 ghante pehle halka dinner.']),
        ),
      ),
  },
  {
    id: 'motivation',
    keywords: ['motivation', 'motivated', 'lazy', 'aalas', 'mann nahi', 'man nahi', 'give up', 'quit', 'bore', 'bored', 'demotivated', 'haar'],
    answer: ({ ctx, say }) => {
      const s = ctx.streakDays ?? 0;
      const w = ctx.activeDaysThisWeek;
      const proof =
        s > 0 || w
          ? say(
              `Look at what you’ve done: **${s}-day streak**${w !== undefined ? ` and ${w} of the last 7 days active` : ''}. That’s real.`,
              `Dekho aapne kya kiya hai: **${s} din ka streak**${w !== undefined ? ` aur pichhle 7 mein se ${w} din active` : ''}. Ye asli mehnat hai.`,
            )
          : say('Every journey starts with one day — today can be day one.', 'Har safar ek din se shuru hota hai — aaj pehla din ho sakta hai.');
      return msg(
        say(
          `Motivation comes and goes — habits carry you. ${proof}\n\n` +
            bullets(['The 2-minute rule: just put on your shoes and do one exercise. Usually you’ll keep going.', 'Lower the bar today, don’t skip it: a 10-minute walk still counts.', 'Train with someone — a partner makes it easier.']),
          `Motivation aata-jaata rehta hai — aadat aage le jaati hai. ${proof}\n\n` +
            bullets(['2 minute ka rule: bas joote pehno aur ek exercise karo. Aksar aage bhi kar loge.', 'Aaj target chhota karo, chhodo mat: 10 minute walk bhi ginti mein hai.', 'Kisi ke saath karo — saathi ho to aasaan lagta hai.']),
        ),
      );
    },
  },
  {
    id: 'festival',
    keywords: ['shaadi', 'wedding', 'festival', 'party', 'diwali', 'holi', 'eid', 'biryani', 'buffet'],
    answer: ({ say }) =>
      msg(
        say(
          '🎉 Enjoy weddings and festivals without any guilt! Here is your FitBuddy smart strategy:\n\n' +
            '1. **Pre-party trick:** Drink 2 large glasses of water and have a small protein snack (sattu, curd, or boiled eggs) before leaving. You won’t arrive ravenous.\n' +
            '2. **Plate rule:** Load 1/2 your plate with salad, tandoori starters, paneer tikka, or dal/meat first. Eat the heavy fried snacks / sweets slowly in moderation.\n' +
            '3. **Post-dinner 15-min stroll:** A gentle walk after a feast helps lower glucose spikes significantly.\n' +
            '4. **Next day recovery:** Do NOT starve or skip meals! Drink extra water, eat your regular home dal-roti, and hit your planned workout.',
          '🎉 Shaadi aur tyohaar bina guilt ke enjoy karo! FitBuddy ki smart strategy:\n\n' +
            '1. **Jaane se pehle:** 2 bade glass paani aur thoda protein (sattu, dahi ya ubla anda). Bahut bhookhe nahi pahunchoge.\n' +
            '2. **Plate rule:** pehle aadhi plate salad, tandoori starters, paneer tikka ya dal se bharo. Fried aur meetha dheere aur thoda.\n' +
            '3. **Khane ke baad 15 min walk:** sugar spike kam hota hai.\n' +
            '4. **Agle din:** bhookhe mat raho, meal skip mat karo! Extra paani, ghar ka dal-roti, aur workout.',
        ),
      ),
  },
  {
    id: 'greeting',
    keywords: ['hi', 'hello', 'hey', 'namaste', 'namaskar', 'good morning', 'good evening', 'kaise ho'],
    answer: (a) => {
      const { profile, ctx, say } = a;
      const name = profile.displayName ? ` ${profile.displayName}` : '';
      const w = ctx.workout
        ? ctx.workout.doneToday
          ? say('Workout: done ✅', 'Workout: ho gaya ✅')
          : say(`Workout: ${ctx.workout.title}`, `Workout: ${ctx.workout.title}`)
        : null;
      const lines = [todaySoFar(a), w].filter(Boolean);
      return msg(
        say(`Namaste${name}! 👋`, `Namaste${name}! 👋`) +
          (lines.length ? `\n\n${lines.join('\n')}` : '') +
          say('\n\nAsk me anything — what to eat, protein, a missed workout, belly fat…', '\n\nKuch bhi poocho — kya khaun, protein, workout miss ho gaya, pet ki charbi…'),
      );
    },
  },
  {
    id: 'thanks',
    keywords: ['thanks', 'thank you', 'shukriya', 'dhanyawad'],
    answer: ({ say }) => msg(say('Anytime! Small steps every day — you’ve got this. 💪', 'Koi baat nahi! Roz thode kadam — aap kar loge. 💪')),
  },
];

/** Starter questions that best match the words the user did type, for the "did you mean" chips. */
function suggestFor(q: string, prompts: string[]): string[] {
  const words = q.split(' ').filter((w) => w.length >= 4);
  const scored = prompts.map((p, i) => {
    const np = normalize(p);
    return { p, i, score: words.filter((w) => hasKeyword(np, w)).length };
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.slice(0, 3).map((x) => x.p);
}

function fallback({ q, say }: Args): CoachAnswer {
  const hinglish = say('en', 'hi') === 'hi';
  return {
    message: say(
      'Sorry, I didn’t quite get that. I’m an offline coach, so I work best with short questions like:\n\n' +
        bullets(['“How much protein in paneer?”', '“How to do a squat?”', '“What should I eat now?”', '“I missed my workout”']) +
        '\n\nOr tap one of these:',
      'Maaf karna, samajh nahi aaya. Main offline coach hoon, chhote sawaal best samajhta hoon, jaise:\n\n' +
        bullets(['“Paneer mein kitna protein?”', '“Squat kaise karte hain?”', '“Abhi kya khaun?”', '“Workout miss ho gaya”']) +
        '\n\nYa inme se ek dabao:',
    ),
    suggestions: suggestFor(q, hinglish ? COMMON_PROMPTS : COMMON_PROMPTS_EN),
  };
}

/** A friendly hello for the topic cards' default, without the "didn't understand" wording. */
function intro({ profile, say }: Args): CoachAnswer {
  return msg(
    say(
      `Hello ${profile.displayName ?? 'there'}! Ask me about food, workouts, water or sleep.`,
      `Namaste ${profile.displayName ?? ''}! Khana, workout, paani ya neend, kuch bhi poocho.`,
    ),
  );
}

/** Scores each intent by how many of its keywords appear; ties go to the earlier, more specific intent. */
export function matchIntent(query: string): string | null {
  const q = normalize(query);
  let best: { id: string; score: number } | null = null;
  for (const intent of INTENTS) {
    let score = intent.keywords.filter((k) => hasKeyword(q, k)).length;
    if (intent.id === 'schedule' && daysMentioned(q) && /\b(week|hafte|hafta|schedule|plan|make|change|kar do|karo|workout)\b/.test(q)) score += 2;
    if (score > 0 && (!best || score > best.score)) best = { id: intent.id, score };
  }
  return best?.id ?? null;
}

export function answerCoachQuery(query: string, profile: Profile, ctx: CoachContext = {}): CoachAnswer {
  const raw = query.toLowerCase().trim();

  // Medical red flags always route to a doctor, before any other rule.
  if (RED_FLAGS.some((r) => r.test(raw))) return { message: RED_FLAG_MESSAGE };

  const q = normalize(query);
  const hi = isHinglish(q);
  const args: Args = { profile, ctx, q, say: (en, hin) => (hi ? hin : en) };
  const id = matchIntent(query);
  const intent = INTENTS.find((i) => i.id === id);
  // A bare name like "plank" or "paneer tikka": short, and no topic matched.
  const justAName = !intent && q.split(' ').length <= 3;

  // "How do I do a squat?": steps from the exercise catalogue.
  if (ctx.exercises?.length && (asksHowTo(query) || justAName)) {
    const ex = findExercise(query, ctx.exercises);
    if (ex) return msg(exerciseAnswer(ex, args.say));
  }
  // "Protein in paneer?" or just "samosa": numbers from the food catalogue.
  if (ctx.foods?.length && (asksForNumbers(query) || justAName)) {
    const food = findFood(query, ctx.foods);
    if (food) return msg(foodAnswer(food, args.say));
  }
  return intent ? intent.answer(args) : fallback(args);
}


/** Answers one topic directly, in the chosen language. Used by the coach's action cards. */
export function answerTopic(topic: string, profile: Profile, ctx: CoachContext, hinglish: boolean): CoachAnswer {
  const args: Args = { profile, ctx, q: '', say: (en, hin) => (hinglish ? hin : en) };
  const intent = INTENTS.find((i) => i.id === topic);
  return intent ? intent.answer(args) : intro(args);
}
