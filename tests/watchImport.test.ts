import JSZip from 'jszip';
import { beforeEach, expect, it } from 'vitest';
import { dropDuplicates, readWatchFiles } from '../src/lib/watchImport';
import { freeze, log } from './helpers';

const file = (name: string, content: string | Uint8Array<ArrayBuffer>) => new File([content], name);
const read = (files: File[], miles = false) =>
  readWatchFiles(files, { age: 40, kg: 70, miles, loadZip: async () => JSZip });
const ACTIVITIES =
  'Activity Type,Date,Favorite,Title,Distance,Calories,Time,Avg HR\n' +
  'Running,2026-12-21 06:30:00,false,"Run, easy",5.20,"1,320",00:31:10,151\n';
beforeEach(() => void freeze());

it('reads Garmin activities', async () => {
  const { days, seen } = await read([file('Activities.csv', ACTIVITIES)]);
  expect(seen).toEqual({ workouts: 1 });
  expect(Object.values(days['2026-12-21'].workouts!)[0]).toMatchObject({
    type: 'run',
    start: '06:30',
    km: 5.2,
    kcal: 1320,
    hr: 151,
    notes: 'Run, easy',
  });
});
it('converts miles', async () => {
  const { days } = await read([file('Activities.csv', ACTIVITIES)], true);
  expect(Object.values(days['2026-12-21'].workouts!)[0].km).toBeCloseTo(8.37, 2);
});
it("reads Garmin's sleep file, score included", async () => {
  const text = 'Sleep Score 4 Weeks,Score,Quality,Duration\n2026-12-21,82,Good,7h 25min\n';
  const { days } = await read([file('Sleep.csv', text)]);
  expect(days['2026-12-21'].sleep).toMatchObject({ hours: 7.42, score: 82 });
});
it('looks inside a ZIP and names what it cannot read', async () => {
  const zip = new JSZip().file('steps.csv', 'Date,Steps\n2026-12-20,"8,123"\n');
  const bytes = (await zip.generateAsync({ type: 'uint8array' })) as Uint8Array<ArrayBuffer>;
  const { days, unread } = await read([file('all.zip', bytes), file('run.fit', 'x')]);
  expect(days['2026-12-20'].steps).toBe(8123);
  expect(unread).toEqual(['run.fit']);
});
it('skips a workout already typed in by hand', async () => {
  const { days } = await read([file('Activities.csv', ACTIVITIES)]);
  const have = log({
    '2026-12-21': { workouts: { m: { type: 'run', start: '06:40', min: 30, intensity: 'moderate' } } },
  });
  expect(dropDuplicates(days, have)).toBe(1);
  expect(days['2026-12-21'].workouts).toEqual({});
});
