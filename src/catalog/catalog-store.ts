import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { customFoodToFood, type CustomFood } from '@/domain/foods';
import { supabase } from '@/services/supabase';
import { useAppStore } from '@/store/app-store';

import {
  buildCatalog,
  exerciseFromRow,
  focusAreaFromRow,
  foodFromRow,
  habitFromRow,
  skipReasonFromRow,
  type Catalog,
  type CatalogData,
} from './types';

/** Refresh the cached catalogue at most this often, and always on demand. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface CatalogState {
  data: CatalogData | null;
  fetchedAt: number | null;
  status: Status;
  error: string | null;
  /** Derived indexes; not persisted. */
  catalog: Catalog | null;
  load: (opts?: { force?: boolean }) => Promise<void>;
}

const EXERCISE_COLUMNS =
  'id,name,category,level,equipment,force,mechanic,primary_muscles,secondary_muscles,instructions,image_urls,low_impact,priority';

async function fetchCatalog(): Promise<CatalogData> {
  const [foods, focusAreas, skipReasons, habits] = await Promise.all([
    supabase.from('foods').select('*').order('sort'),
    supabase.from('focus_areas').select('*').order('sort'),
    supabase.from('skip_reasons').select('*').order('sort'),
    supabase.from('habits').select('*').order('sort'),
  ]);
  for (const r of [foods, focusAreas, skipReasons, habits]) if (r.error) throw r.error;

  // PostgREST caps responses at 1000 rows by default, so page through exercises.
  const exercises: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await supabase.from('exercises').select(EXERCISE_COLUMNS).order('id').range(from, from + 499);
    if (error) throw error;
    exercises.push(...data);
    if (data.length < 500) break;
  }

  return {
    foods: foods.data!.map(foodFromRow),
    exercises: exercises.map(exerciseFromRow),
    focusAreas: focusAreas.data!.map(focusAreaFromRow),
    skipReasons: skipReasons.data!.map(skipReasonFromRow),
    habits: habits.data!.map(habitFromRow),
  };
}

export const useCatalogStore = create<CatalogState>()(
  persist(
    (set, get) => ({
      data: null,
      fetchedAt: null,
      status: 'idle',
      error: null,
      catalog: null,

      load: async ({ force = false } = {}) => {
        const { fetchedAt, status, data } = get();
        if (status === 'loading') return;
        const fresh = data && fetchedAt && Date.now() - fetchedAt < MAX_AGE_MS;
        if (fresh && !force) {
          set({ status: 'ready' });
          return;
        }
        set({ status: 'loading', error: null });
        try {
          const next = await fetchCatalog();
          set({ data: next, catalog: buildCatalog(next), fetchedAt: Date.now(), status: 'ready' });
        } catch (e) {
          // Keep working from the cached copy when offline.
          const message = e instanceof Error ? e.message : String(e);
          set({ status: get().catalog ? 'ready' : 'error', error: message });
        }
      },
    }),
    {
      name: 'fitsaathi/catalog',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ data, fetchedAt }) => ({ data, fetchedAt }),
      // Without a downloaded copy, start from the bundled one; fetchedAt stays null so the next load replaces it.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<CatalogState>;
        if (p.data) return { ...current, ...p, catalog: buildCatalog(p.data) };
        const { bundledCatalogData } = require('./bundled') as typeof import('./bundled');
        return { ...current, ...p, data: null, catalog: buildCatalog(bundledCatalogData), status: 'ready' };
      },
    },
  ),
);

/** Adds the user's own foods to a catalogue. */
export function withCustomFoods(catalog: Catalog, custom: CustomFood[]): Catalog {
  if (!custom.length) return catalog;
  const customFoods = custom.map(customFoodToFood);
  return {
    ...catalog,
    customFoods,
    foodsByKey: { ...catalog.foodsByKey, ...Object.fromEntries(customFoods.map((f) => [f.key, f])) },
  };
}

/** For screens rendered behind the catalogue gate in App.tsx. Includes the user's own foods. */
export function useCatalog(): Catalog {
  const catalog = useCatalogStore((s) => s.catalog);
  const custom = useAppStore((s) => s.customFoods);
  const merged = useMemo(() => (catalog ? withCustomFoods(catalog, custom) : null), [catalog, custom]);
  if (!merged) throw new Error('Catalogue not loaded');
  return merged;
}
