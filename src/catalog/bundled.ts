// Catalogue shipped inside the app, built from the same seed files that populate Supabase
// (exercises: scripts/build-seed.mjs). Used until the first download succeeds, so a fresh
// install opens without internet.
import focusAreas from '../../supabase/seed/focus_areas.json';
import foods from '../../supabase/seed/foods.json';
import habits from '../../supabase/seed/habits.json';
import skipReasons from '../../supabase/seed/skip_reasons.json';
import exercises from './bundled-exercises.json';
import { focusAreaFromRow, foodFromRow, habitFromRow, skipReasonFromRow, type CatalogData, type Exercise } from './types';

export const bundledCatalogData: CatalogData = {
  foods: foods.map(foodFromRow),
  exercises: exercises as Exercise[],
  focusAreas: focusAreas.map(focusAreaFromRow),
  skipReasons: skipReasons.map(skipReasonFromRow),
  habits: habits.map(habitFromRow),
};
