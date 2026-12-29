import { expect, it } from 'vitest';
import { FOODS, portionOf, productAsFood, searchFoods, unitsOf } from '../src/data/foods';

const whey = productAsFood({ id: 'w', name: 'Gold Whey', unit: 'scoop', g: 31, per: [380, 78, 6, 4, 0], q: 'p' });

it('has complete, unique entries', () => {
  expect(new Set(FOODS.map((f) => f.name)).size).toBe(FOODS.length);
  for (const f of FOODS) {
    expect(f.per, f.name).toHaveLength(5);
    expect(
      f.per.every((n) => Number.isFinite(n) && n >= 0),
      f.name,
    ).toBe(true);
  }
});
it('needs every word to match, and puts own products first', () => {
  expect(searchFoods([...FOODS, whey], 'whey')[0].name).toBe('Gold Whey');
  expect(searchFoods(FOODS, 'dal zzz')).toEqual([]);
  expect(searchFoods(FOODS, '  ')).toEqual([]);
});
it('works out a portion from the measure', () => {
  expect(unitsOf(whey)[0]).toEqual(['scoop', 31]);
  expect(portionOf(whey, 0, 2)).toMatchObject({ unit: 'scoop', g: 62, kcal: 236, p: 48.4 });
});
