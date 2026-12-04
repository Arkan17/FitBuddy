/**
 * Catalogue content (foods, exercises, focus areas, skip reasons, habits) lives in Supabase.
 * These types mirror the tables; `buildCatalog` adds lookup indexes once per fetch.
 */

/** 'outside' is restaurant and street food: logged when eaten, never planned. */
export type FoodCategory = 'grain' | 'dal' | 'sabzi' | 'dairy' | 'egg' | 'meat' | 'snack' | 'fruit' | 'drink' | 'outside';
export type FoodTag = 'dairy' | 'egg' | 'meat';
/** Role on the plate. Substitutes are picked from the same role. */
export type FoodRole = 'base' | 'protein' | 'veg' | 'extra';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface FoodUnit {
  key: string;
  /** Household measure, e.g. "1 medium roti" or "1 katori (≈150 ml)". */
  label: string;
  kcal: number;
  proteinG: number;
}

export interface Food {
  key: string;
  name: string;
  category: FoodCategory;
  role: FoodRole;
  tags: FoodTag[];
  mealSlots: MealSlot[];
  /** Ready in about 10 minutes without real cooking. */
  quick: boolean;
  /** 1 = everyday staple, 3 = relatively costly. */
  costTier: 1 | 2 | 3;
  /** Relative uncertainty of a home portion: 0.3 means ±30%. */
  variability: number;
  units: FoodUnit[];
  imageUrl: string | null;
}

export type ExerciseLevel = 'beginner' | 'intermediate' | 'expert';

export interface Exercise {
  id: string;
  name: string;
  category: string;
  level: ExerciseLevel;
  equipment: string;
  force: string | null;
  mechanic: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  /** Ordered frames: start and end position. May be empty. */
  imageUrls: string[];
  lowImpact: boolean;
  priority: number;
}

export interface FocusArea {
  key: string;
  label: string;
  description: string;
  /** Empty = whole body. */
  muscles: string[];
}

export type SkipStrategy = 'other_household' | 'different_food' | 'quick' | 'cheaper' | 'lighter' | 'ate_outside';

export interface SkipReason {
  key: string;
  label: string;
  strategy: SkipStrategy;
}

export interface HabitDef {
  key: string;
  /** May contain {sleepTime}, {wakeTime} or {workoutTime}. */
  title: string;
  hint: string;
}

export interface CatalogData {
  foods: Food[];
  exercises: Exercise[];
  focusAreas: FocusArea[];
  skipReasons: SkipReason[];
  habits: HabitDef[];
}

export interface Catalog extends CatalogData {
  /** Catalogue foods plus the user's own (keys "custom:<id>"). */
  foodsByKey: Record<string, Food>;
  /** The user's own foods and saved meals, as foods. Not in `foods`, which is the shared catalogue. */
  customFoods: Food[];
  exercisesById: Record<string, Exercise>;
}

export function buildCatalog(data: CatalogData): Catalog {
  return {
    ...data,
    foodsByKey: Object.fromEntries(data.foods.map((f) => [f.key, f])),
    customFoods: [],
    exercisesById: Object.fromEntries(data.exercises.map((e) => [e.id, e])),
  };
}

// Row mappers (snake_case table rows → app types) ----------------------------

type Row = Record<string, unknown>;

export const foodFromRow = (r: Row): Food => ({
  key: r.key as string,
  name: r.name as string,
  category: r.category as FoodCategory,
  role: r.role as FoodRole,
  tags: (r.tags as FoodTag[]) ?? [],
  mealSlots: (r.meal_slots as MealSlot[]) ?? [],
  quick: !!r.quick,
  costTier: Number(r.cost_tier) as Food['costTier'],
  variability: Number(r.variability),
  units: r.units as FoodUnit[],
  imageUrl: (r.image_url as string | null) ?? null,
});

export const exerciseFromRow = (r: Row): Exercise => ({
  id: r.id as string,
  name: r.name as string,
  category: r.category as string,
  level: r.level as ExerciseLevel,
  equipment: (r.equipment as string) ?? 'body only',
  force: (r.force as string | null) ?? null,
  mechanic: (r.mechanic as string | null) ?? null,
  primaryMuscles: (r.primary_muscles as string[]) ?? [],
  secondaryMuscles: (r.secondary_muscles as string[]) ?? [],
  instructions: (r.instructions as string[]) ?? [],
  imageUrls: (r.image_urls as string[]) ?? [],
  lowImpact: !!r.low_impact,
  priority: Number(r.priority ?? 0),
});

export const focusAreaFromRow = (r: Row): FocusArea => ({
  key: r.key as string,
  label: r.label as string,
  description: r.description as string,
  muscles: (r.muscles as string[]) ?? [],
});

export const skipReasonFromRow = (r: Row): SkipReason => ({
  key: r.key as string,
  label: r.label as string,
  strategy: r.strategy as SkipStrategy,
});

export const habitFromRow = (r: Row): HabitDef => ({
  key: r.key as string,
  title: r.title as string,
  hint: r.hint as string,
});
