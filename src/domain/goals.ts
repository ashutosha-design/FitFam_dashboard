import { addDays, diff, today, weekStart } from './dates';
import { isActive } from './day';
import { sorted } from './history';
import type { Day, Days, Goal, GoalType, Workout } from './types';
import { avg, items, num, sum } from './util';

export const GOALS: Record<GoalType, { name: string; unit: string; lower?: boolean }> = {
  run: { name: 'Run a distance under a time', unit: 'min', lower: true },
  sessions: { name: 'Complete a number of workouts', unit: 'sessions' },
  weight: { name: 'Reach a body weight', unit: 'kg' },
  reps: { name: 'Reps in one go', unit: 'reps' },
  rhr: { name: 'Lower resting heart rate', unit: 'bpm', lower: true },
  weekly: { name: 'Exercise days every week', unit: 'days' },
  steps: { name: 'Daily step target', unit: 'steps/day' },
  waist: { name: 'Reach a waist size', unit: 'cm' },
  custom: { name: 'Something else', unit: '' },
};
export const repsOf = (w: Workout, ex: string) =>
  items(w.sets)
    .filter(
      (s) =>
        (s.ex || '')
          .toLowerCase()
          .replace(/[^a-z]/g, '')
          .replace(/s$/, '') ===
        ex
          .toLowerCase()
          .replace(/[^a-z]/g, '')
          .replace(/s$/, ''),
    )
    .map((s) => +s.reps || 0);
export interface GoalState {
  cur: number | null;
  start: number;
  target: number;
  pct: number;
  status: 'Not started' | 'In progress' | 'Achieved';
  left: number | null;
  hit: boolean;
}
export function goalState(g: Omit<Goal, 'pid' | 'title'>, days: Days): GoalState {
  const keys = sorted(days).filter((k) => k >= (g.startDate || '0') && k <= today()),
    all = keys.map((k) => days[k]);
  let cur: number | null = null;
  const last = (f: (d: Day) => number | null) => {
    for (let i = all.length - 1; i >= 0; i--) {
      const v = f(all[i]);
      if (v != null) return v;
    }
    return null;
  };
  if (g.type === 'run') {
    const km = num(g.km) ?? 0;
    const t = all
      .flatMap((d) => items(d.workouts))
      .filter((w) => ['run', 'treadmill'].includes(w.type) && km > 0 && (w.km || 0) >= km * 0.995 && !!w.min)
      .map((w) => (w.min! / w.km!) * km);
    if (t.length) cur = Math.min(...t);
  } else if (g.type === 'sessions') cur = sum(all.map((d) => items(d.workouts).length)) + (num(g.start) || 0);
  else if (g.type === 'weight') cur = last((d) => num(d.kg));
  else if (g.type === 'reps') {
    const r = all.flatMap((d) => items(d.workouts)).flatMap((w) => repsOf(w, g.exercise || 'push-up'));
    if (r.length) cur = Math.max(...r);
  } else if (g.type === 'rhr') {
    const r = all
      .map((d) => num(d.rhr))
      .filter((v): v is number => v != null)
      .slice(-7);
    if (r.length) cur = avg(r);
  } else if (g.type === 'weekly') {
    const ws = weekStart(today());
    cur = Object.keys(days).filter((k) => k >= ws && k <= today() && isActive(days[k])).length;
  } else if (g.type === 'steps') {
    const r = keys
      .slice(-14)
      .filter((k) => k > addDays(today(), -8))
      .map((k) => num(days[k].steps))
      .filter((v): v is number => v != null);
    if (r.length) cur = avg(r);
  } else if (g.type === 'waist') cur = last((d) => num(d.body?.waist));
  const man = num(g.manual);
  if (man != null)
    cur =
      cur == null || g.type === 'custom'
        ? man
        : g.type === 'run'
          ? Math.min(cur, man)
          : g.type === 'reps'
            ? Math.max(cur, man)
            : cur;
  const start = num(g.start) ?? 0,
    target = num(g.target) ?? 0;
  let pct = 0;
  if (cur != null)
    pct =
      g.type === 'weekly' || g.type === 'steps'
        ? cur / target
        : target === start
          ? cur === target
            ? 1
            : 0
          : (cur - start) / (target - start);
  pct = Math.round(Math.max(0, Math.min(1, pct || 0)) * 100);
  const hit =
    cur != null &&
    (g.type === 'weekly' || g.type === 'steps' ? cur >= target : target >= start ? cur >= target : cur <= target);
  if (hit) pct = 100;
  else pct = Math.min(pct, 99);
  const done = hit || (!!g.achievedOn && !['weekly', 'steps'].includes(g.type));
  const status: GoalState['status'] = done
    ? 'Achieved'
    : cur == null || (pct === 0 && cur === start)
      ? 'Not started'
      : 'In progress';
  return { cur, start, target, pct: done ? 100 : pct, status, left: g.date ? diff(today(), g.date) : null, hit };
}
