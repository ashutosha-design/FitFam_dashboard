import { expect, it } from 'vitest';
import { createMemoryStore } from '../src/store/memory';
import { deepMerge, splitPath } from '../src/store/paths';
import type { Collections } from '../src/store/types';

it('merges nested fields and keeps the rest', () => {
  const a = { kg: 70, meals: { a: { kcal: 1 }, b: { kcal: 2 } } };
  expect(deepMerge(a, { meals: { b: null } })).toEqual({ kg: 70, meals: { a: { kcal: 1 }, b: null } });
  expect(a.meals.b).toEqual({ kcal: 2 });
});
it('splits a path', () => {
  expect(splitPath('days/p1_2026-12-29')).toEqual(['days', 'p1_2026-12-29']);
});
it("tells watchers about one person's changes, and deletes a profile with its days", async () => {
  const store = createMemoryStore({ 'profiles/p': { name: 'P' } });
  let seen: Collections['days'][] = [];
  store.watch('days', 'p', (d) => (seen = d));
  await store.merge('days/p_2026-12-29', { pid: 'p', date: '2026-12-29', steps: 10 });
  await store.merge('days/q_2026-12-29', { pid: 'q', date: '2026-12-29', steps: 20 });
  expect(seen.map((d) => d.steps)).toEqual([10]);
  await store.remove('profiles/p');
  expect(seen).toEqual([]);
});
