// Test catalogue built from the same seed files the app ships with.
import focusAreas from '../seed/focus_areas.json';
import foods from '../seed/foods.json';
import habits from '../seed/habits.json';
import skipReasons from '../seed/skip_reasons.json';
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
