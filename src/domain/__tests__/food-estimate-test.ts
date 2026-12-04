import { bundledCatalogData } from '@/catalog/bundled';

import { estimateFood, recogniseDish } from '../food-estimate';

const foods = bundledCatalogData.foods;
const guess = (
  name: string,
  opts: Partial<Parameters<typeof estimateFood>[0]> = {},
) => estimateFood({ name, foods, ...opts });

describe('estimateFood', () => {
  it('recognises a dish inside a personal name', () => {
    const e = guess('Mom’s aloo paratha')!;
    expect(e.basis).toEqual(['Aloo paratha']);
    expect(e.kcal).toBe(290);
    expect(e.fromKind).toBe(false);
  });

  it('adds up combinations without double-counting words', () => {
    expect(recogniseDish('rajma chawal', foods).map(k => k.label)).toEqual([
      'Rajma / chole',
      'Rice',
    ]);
    expect(guess('rajma chawal')!.kcal).toBe(405);
    expect(recogniseDish('paneer paratha', foods).map(k => k.label)).toEqual([
      'Paneer paratha',
    ]);
  });

  it('scales by portion, count and richness', () => {
    expect(guess('aloo paratha', { portion: 'large' })!.kcal).toBe(405);
    expect(guess('3 idli')!.kcal).toBe(120);
    expect(guess('2 roti aur dal')!.kcal).toBe(290);
    expect(guess('butter paratha')!.kcal).toBe(240);
  });

  it('adds oil for food from outside, but not to dishes that are already restaurant portions', () => {
    expect(guess('dal', { outside: true })!.kcal).toBe(145);
    expect(guess('chicken biryani', { outside: true })!.kcal).toBe(700);
  });

  it('needs a kind of food when the name is unknown', () => {
    expect(guess('grandma special')).toBeNull();
    const e = guess('grandma special', { kind: 'sweet' })!;
    expect(e.fromKind).toBe(true);
    expect(e.kcal).toBe(300);
  });
});
