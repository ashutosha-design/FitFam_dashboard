import { intensityMin } from './activities';
import type { Day, Targets } from './types';
import { items, num, sum } from './util';

export interface SleepResult {
  h: number;
  score: number;
  device: boolean;
}
export function sleepOf(d: Partial<Day> | undefined | null, target = 8): SleepResult | null {
  const s = d?.sleep;
  if (!s) return null;
  let h = num(s.hours);
  if (h == null && s.bed && s.wake) {
    const m = (t: string) => {
      const [a, b] = t.split(':').map(Number);
      return a * 60 + b;
    };
    h = ((m(s.wake) - m(s.bed) + 1440) % 1440) / 60;
  }
  if (h == null) return null;
  const own = num(s.score),
    felt = num(s.quality),
    wakes = num(s.wakes);
  if (own != null) return { h, score: own, device: true };
  const dur = Math.max(0, 1 - Math.max(0, target - 1 - h) / 4 - Math.max(0, h - target - 1.5) / 6);
  const parts = [[60, dur]];
  if (felt != null) parts.push([30, (felt - 1) / 4]);
  if (wakes != null) parts.push([10, Math.max(0, 1 - wakes / 5)]);
  return {
    h,
    score: Math.round((sum(parts.map(([w, v]) => w * v)) / sum(parts.map((x) => x[0]))) * 100),
    device: false,
  };
}
export interface Nutrition {
  kcal: number;
  p: number;
  c: number;
  f: number;
  fi: number;
  n: number;
}
export function nutrition(d: Partial<Day> | undefined | null): Nutrition {
  const t = { kcal: 0, p: 0, c: 0, f: 0, fi: 0, n: 0 };
  for (const m of items(d?.meals)) {
    t.kcal += +m.kcal || 0;
    t.p += +m.p || 0;
    t.c += +m.c || 0;
    t.f += +m.f || 0;
    t.fi += +m.fi || 0;
    t.n++;
  }
  return t;
}
export function dayStats(d: Day | undefined, tg?: Pick<Targets, 'sleep'>) {
  const w = items(d?.workouts),
    n = nutrition(d);
  const im = sum(w.map(intensityMin));
  return {
    workouts: w,
    min: sum(w.map((x) => x.min || 0)),
    im: Math.max(im, num(d?.im) || 0),
    burned: sum(w.map((x) => x.kcal || 0)),
    km: sum(w.map((x) => x.km || 0)),
    steps: num(d?.steps),
    rhr: num(d?.rhr),
    water: (num(d?.water) || 0) / 1000,
    food: n,
    sleep: sleepOf(d, tg?.sleep),
    kg: num(d?.kg),
    rest: !!d?.rest,
    fast: !!d?.fast,
  };
}
export type DayStats = ReturnType<typeof dayStats>;
export const isActive = (d: Day | undefined) =>
  !!d && (items(d.workouts).some((w) => (w.min || 0) >= 10) || (num(d.steps) || 0) >= 8000);

export const perfectFood = (s: DayStats, t: Targets) =>
  !!t.kcal &&
  !s.fast &&
  s.food.n >= 3 &&
  Math.abs(s.food.kcal / t.kcal - 1) <= 0.1 &&
  s.food.p >= (t.protein || 0) * 0.9 &&
  s.water >= t.water * 0.8;
export const perfectMove = (s: DayStats, t: Targets) => s.im >= 30 && (s.steps == null || s.steps >= t.steps);
