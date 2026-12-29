import { isActive } from './day';
import { addDays, diff, today } from './dates';
import type { Day, Days, Goal, ISODate, Point, Profile } from './types';
import { avg, num, sum } from './util';

// Up to two recovery days in a row bridge a streak: they keep it alive without adding to it.
export const linked = (days: Days, a: ISODate, b: ISODate) => {
  const gap = diff(a, b) - 1;
  if (gap < 0 || gap > 2) return false;
  for (let i = 1; i <= gap; i++) if (!days[addDays(a, i)]?.rest) return false;
  return true;
};
export function runs(days: Days, from?: ISODate | null, to: ISODate = today()) {
  let n = 0,
    prev: ISODate | null = null;
  return Object.keys(days)
    .sort()
    .filter((k) => (!from || k >= from) && k <= to && isActive(days[k]))
    .map((k) => {
      n = prev && linked(days, prev, k) ? n + 1 : 1;
      prev = k;
      return { k, n };
    });
}
export function streak(days: Days, end: ISODate = today()) {
  const r = runs(days, null, end),
    l = r[r.length - 1];
  return l && (l.k === end || linked(days, l.k, end)) ? l.n : 0;
}
export const sorted = (days: Days) => Object.keys(days).sort();
export const series = (
  days: Days,
  f: (d: Day) => number | null | undefined,
  from?: ISODate | null,
  to?: ISODate | null,
): Point[] =>
  sorted(days)
    .filter((k) => (!from || k >= from) && (!to || k <= to))
    .map((k) => ({ x: k, y: f(days[k]) }))
    .filter((p): p is Point => p.y != null);
export const latest = (days: Days, f: (d: Day) => number | null | undefined, to: ISODate = today()): Point | null => {
  const s = series(days, f, null, to);
  return s.length ? s[s.length - 1] : null;
};

export function weightTrend(days: Days, p: Partial<Profile>) {
  const s = series(days, (d) => num(d.kg), addDays(today(), -42), today());
  if (s.length < 3 || diff(s[0].x, s[s.length - 1].x) < 10) return null;
  const xs = s.map((q) => diff(s[0].x, q.x)),
    ys = s.map((q) => q.y),
    mx = avg(xs),
    my = avg(ys);
  const den = sum(xs.map((x) => (x - mx) ** 2));
  if (!den) return null;
  const slope = sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / den,
    cur = ys[ys.length - 1],
    left = (num(p.targetWeight) || cur) - cur;
  const eta = Math.abs(left) < 0.3 ? 0 : slope * left > 0 && Math.abs(slope) > 0.005 ? Math.round(left / slope) : null;
  return { perWeek: slope * 7, eta: eta != null && eta < 1500 ? eta : null };
}

// ---- weight path: where the scale should be on each day to reach the target on the target date ----
export interface WeightPath {
  from: ISODate;
  to: ISODate;
  a: number;
  b: number;
  perWeek: number;
  at: (k: ISODate) => number;
}
export function weightPath(p: Partial<Profile>, goals: Goal[], days: Days): WeightPath | null {
  const g = goals
    .filter((x) => x.type === 'weight' && x.date && !x.achievedOn && num(x.start) && num(x.target))
    .sort((a, b) => a.date!.localeCompare(b.date!))[0];
  const first = series(days, (d) => num(d.kg))[0];
  const target = num(p.targetWeight);
  const plan = p.plan && p.plan.mode !== 'keep' && num(p.plan.kg) ? p.plan : null;

  let w: { from: ISODate; a: number; to: ISODate; b: number } | null = null;
  if (plan && p.targetDate && target) w = { from: plan.start, a: +plan.kg, to: p.targetDate, b: target };
  else if (g?.date && g.startDate) w = { from: g.startDate, a: num(g.start)!, to: g.date, b: num(g.target)! };
  else if (p.targetDate && target && first) w = { from: first.x, a: first.y, to: p.targetDate, b: target };

  if (!w || w.to <= w.from) return null;
  const { from, a, to, b } = w;
  const n = diff(from, to);
  return { ...w, at: (k) => a + (b - a) * Math.max(0, Math.min(1, diff(from, k) / n)), perWeek: ((b - a) / n) * 7 };
}
