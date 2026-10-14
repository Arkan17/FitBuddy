// Test catalogue built from the same seed files that populate Supabase.
import focusAreas from '../../../supabase/seed/focus_areas.json';
import foods from '../../../supabase/seed/foods.json';
import habits from '../../../supabase/seed/habits.json';
import skipReasons from '../../../supabase/seed/skip_reasons.json';
import { buildCatalog, focusAreaFromRow, foodFromRow, habitFromRow, skipReasonFromRow, type Exercise } from '../types';
import exercises from './exercises.json';

export const testCatalog = buildCatalog({
  foods: foods.map(foodFromRow),
  exercises: exercises as Exercise[],
  focusAreas: focusAreas.map(focusAreaFromRow),
  skipReasons: skipReasons.map(skipReasonFromRow),
  habits: habits.map(habitFromRow),
});

export const FOODS = testCatalog.foodsByKey;
