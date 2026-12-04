#!/usr/bin/env node
/**
 * Builds the exercise catalogue the app ships with (src/catalog/bundled-exercises.json) and the
 * test fixture from the free-exercise-db dataset (https://github.com/yuhonas/free-exercise-db,
 * public domain / Unlicense) plus src/catalog/seed/custom_exercises.json.
 *
 *   node scripts/build-seed.mjs [path/to/exercises.json]
 *
 * Without a path the dataset is downloaded. Foods, habits and the rest are edited directly in
 * src/catalog/seed/*.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const seedDir = join(root, 'src/catalog/seed');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

const EXDB_JSON = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
// Served through jsDelivr's CDN: raw.githubusercontent.com is slow or blocked on some networks.
const EXDB_IMAGES = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/';

// Not useful for a home-first fat-loss app, and risky without coaching.
const INACTIVE_CATEGORIES = new Set(['olympic weightlifting', 'strongman']);
const HIGH_IMPACT_CATEGORIES = new Set(['plyometrics', 'olympic weightlifting', 'strongman', 'powerlifting']);
const HIGH_IMPACT_NAME = /jump|jog|run|sprint|rope|burpee|hop|bound|skip/i;

// Familiar, well-photographed basics the generator should reach for first.
const PREFERRED = [
  'Bodyweight_Squat', 'Pushups', 'Incline_Push-Up', 'Plank', 'Butt_Lift_Bridge', 'Dead_Bug', 'Crunches',
  'Reverse_Crunch', 'Side_Bridge', 'Flutter_Kicks', 'Bench_Dips', 'Glute_Kickback', 'Single_Leg_Glute_Bridge',
  'Dumbbell_Lunges', 'Goblet_Squat', 'Dumbbell_Bench_Press', 'One-Arm_Dumbbell_Row', 'Bent_Over_Two-Dumbbell_Row',
  'Dumbbell_Shoulder_Press', 'Hammer_Curls', 'Wide-Grip_Lat_Pulldown', 'Seated_Cable_Rows', 'Leg_Press',
  'Barbell_Squat', 'Romanian_Deadlift', 'Pullups', 'Chin-Up', 'One-Arm_Kettlebell_Swings', 'Mountain_Climbers',
  'Standing_Calf_Raises', 'Bodyweight_Walking_Lunge', 'Calf_Raises_-_With_Bands', 'Air_Bike', 'Step-up_with_Knee_Raise', 'Band_Pull_Apart', 'Fs_Brisk_Walk',
];

async function loadExercises() {
  const path = process.argv[2];
  if (path) return readJson(path);
  const res = await fetch(EXDB_JSON);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  return res.json();
}

const toExerciseRow = (e) => ({
  id: e.id,
  name: e.name,
  category: e.category,
  level: e.level,
  equipment: e.equipment ?? 'body only',
  force: e.force ?? null,
  mechanic: e.mechanic ?? null,
  primary_muscles: e.primaryMuscles ?? [],
  secondary_muscles: e.secondaryMuscles ?? [],
  instructions: e.instructions ?? [],
  image_urls: (e.images ?? []).map((p) => (p.startsWith('http') ? p : EXDB_IMAGES + p)),
  low_impact: !HIGH_IMPACT_CATEGORIES.has(e.category) && !HIGH_IMPACT_NAME.test(e.name),
  priority: PREFERRED.some((id) => id.toLowerCase() === e.id.toLowerCase()) ? 10 : 0,
  is_active: !INACTIVE_CATEGORIES.has(e.category),
});

const exercises = [...(await loadExercises()), ...readJson(join(seedDir, 'custom_exercises.json'))].map(toExerciseRow);
const missing = PREFERRED.filter((id) => !exercises.some((e) => e.id.toLowerCase() === id.toLowerCase()));
if (missing.length) console.warn('Preferred exercises not found:', missing.join(', '));

// A small, representative slice for unit tests, in the app's camelCase shape.
const fixtureKinds = (e) =>
  e.priority > 0 ||
  (e.is_active && e.level !== 'expert' && ['body only', 'dumbbell', 'bands', 'machine', 'cable'].includes(e.equipment) &&
    ['strength', 'stretching', 'plyometrics', 'cardio'].includes(e.category) && e.image_urls.length);
const fixture = exercises
  .filter(fixtureKinds)
  .filter((e, i, all) => e.priority > 0 || all.filter((x) => x.equipment === e.equipment && x.category === e.category).indexOf(e) < 25)
  .map((e) => ({
    id: e.id, name: e.name, category: e.category, level: e.level, equipment: e.equipment, force: e.force, mechanic: e.mechanic,
    primaryMuscles: e.primary_muscles, secondaryMuscles: e.secondary_muscles, instructions: e.instructions.slice(0, 1),
    imageUrls: e.image_urls, lowImpact: e.low_impact, priority: e.priority,
  }));
writeFileSync(join(root, 'src/catalog/__fixtures__/exercises.json'), JSON.stringify(fixture));

// Shipped inside the app so a first launch without internet still has a full catalogue.
const bundled = exercises
  .filter((e) => e.is_active)
  .map((e) => ({
    id: e.id, name: e.name, category: e.category, level: e.level, equipment: e.equipment, force: e.force, mechanic: e.mechanic,
    primaryMuscles: e.primary_muscles, secondaryMuscles: e.secondary_muscles, instructions: e.instructions,
    imageUrls: e.image_urls, lowImpact: e.low_impact, priority: e.priority,
  }));
writeFileSync(join(root, 'src/catalog/bundled-exercises.json'), JSON.stringify(bundled));
console.log(`Wrote bundled catalogue: ${bundled.length} exercises`);
console.log(`Wrote test fixture: ${fixture.length} exercises`);
