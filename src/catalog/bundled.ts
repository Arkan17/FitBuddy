// Catalogue shipped inside the app: foods, habits etc. from ./seed, exercises built by
// scripts/build-seed.mjs. Works without internet.
import focusAreas from './seed/focus_areas.json';
import foods from './seed/foods.json';
import habits from './seed/habits.json';
import skipReasons from './seed/skip_reasons.json';
import exercises from './bundled-exercises.json';
import { focusAreaFromRow, foodFromRow, habitFromRow, skipReasonFromRow, type CatalogData, type Exercise } from './types';

export const bundledCatalogData: CatalogData = {
  foods: foods.map(foodFromRow),
  exercises: exercises as Exercise[],
  focusAreas: focusAreas.map(focusAreaFromRow),
  skipReasons: skipReasons.map(skipReasonFromRow),
  habits: habits.map(habitFromRow),
};
