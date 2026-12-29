import { addDays, diff, parse, today } from './dates';
import { type DayStats, dayStats, isActive } from './day';
import { latest, sorted, weightPath, weightTrend } from './history';
import { foodScore } from './plan';
import { did } from './practices';
import { bmi } from './targets';
import type { Days, Goal, Profile, Targets } from './types';
import { avg, num, sum } from './util';

// ---- health score: points out of 100 from the last 7 days ----
// Anything not logged earns nothing. A part that cannot apply (food or body for children) is left out and the rest scaled up.
export const RANKS: [number, string][] = [
  [0, 'Starter'],
  [40, 'Builder'],
  [60, 'Strong'],
  [75, 'Athlete'],
  [90, 'Elite'],
];
export function health(p: Profile, days: Days, goals: Goal[], tg: Targets) {
  const t = today(),
    ks = [...Array(7)].map((_, i) => addDays(t, -i)),
    st = ks.map((k) => dayStats(days[k], tg)),
    cap = (v: number) => Math.max(0, Math.min(1, v || 0));
  const past = (f: (s: DayStats) => number | null) => {
    const v = st
      .slice(1)
      .map(f)
      .filter((x): x is number => x != null);
    return v.length ? v : [f(st[0])].filter((x): x is number => x != null);
  }; // today is still under way, so it counts only when alone
  const im = sum(st.map((s) => s.im)),
    act = ks.filter((k) => isActive(days[k])).length,
    steps = past((s) => s.steps),
    sl = st.map((s) => s.sleep).filter((s) => s != null),
    plan =
      p.plan && tg.kcal
        ? [...Array(6)]
            .map((_, i) => days[addDays(t, -1 - i)])
            .filter(Boolean)
            .map((d) => foodScore(d, tg))
            .filter((v): v is number => v != null)
        : [],
    food = tg.kcal ? past((s) => (s.food.n && !s.fast ? s.food.kcal : null)) : [],
    calm = ks.filter((k) => did(days[k], 'breath') || did(days[k], 'zazen')).length;
  const kg = latest(days, (d) => num(d.kg)),
    b = kg && bmi(kg.y, p.height),
    path = weightPath(p, goals, days),
    tr = weightTrend(days, p),
    onWay =
      !!kg &&
      ((path && (path.b < path.a ? kg.y <= path.at(kg.x) + 0.3 : kg.y >= path.at(kg.x) - 0.3)) || !!(tr && tr.eta));
  type Row = [name: string, max: number, share: number, text: string, logged: boolean, go: string];
  const rows: Row[] = [
    ['Intensity', 25, cap(im / tg.week), `${im} minutes, aim for ${tg.week}`, true, 'log-workout'],
    [
      'Sleep',
      20,
      sl.length ? cap(avg(sl.map((s) => s.score)) / 100) : 0,
      sl.length ? `Average sleep score ${Math.round(avg(sl.map((s) => s.score)))}` : '',
      !!sl.length,
      'log-sleep',
    ],
    [
      'Steps',
      15,
      steps.length ? cap(avg(steps) / tg.steps) : 0,
      steps.length
        ? `${Math.round(avg(steps)).toLocaleString('en-IN')} a day, target ${tg.steps.toLocaleString('en-IN')}`
        : '',
      !!steps.length,
      'log-workout',
    ],
    ...(tg.kcal
      ? ([
          [
            'Food',
            15,
            plan.length
              ? avg(plan) / 100
              : food.length
                ? avg(food.map((v) => cap(1 - Math.max(0, Math.abs(v / tg.kcal! - 1) - 0.1) * 2)))
                : 0,
            plan.length
              ? `Average plan score ${Math.round(avg(plan))}`
              : food.length
                ? 'How close you eat to your calorie target'
                : '',
            !!food.length,
            'log-food',
          ],
        ] as Row[])
      : []),
    ['Consistency', 10, cap(act / 5), `${act} active ${act === 1 ? 'day' : 'days'}, aim for 5`, true, 'log-workout'],
    ...(tg.minor
      ? []
      : ([
          [
            'Body',
            10,
            b ? Math.max(onWay ? 1 : 0, b < 18.5 ? cap(1 - (18.5 - b) / 4) : b <= 23 ? 1 : cap(1 - (b - 23) / 12)) : 0,
            b ? (onWay ? 'Weight moving toward your target' : `BMI ${b.toFixed(1)}`) : '',
            !!b,
            'log-body',
          ],
        ] as Row[])),
    [
      'Mindfulness',
      5,
      cap(calm / 5),
      `${calm} ${calm === 1 ? 'day' : 'days'} of breathing or zazen, aim for 5`,
      true,
      'goals',
    ],
  ];
  const parts = rows.map(([name, max, v, text, on, go]) => ({
    name,
    max,
    v,
    pts: max * v,
    text: on ? text : 'Not logged yet',
    go,
  }));
  const all = sum(parts.map((q) => q.max));
  const score = Math.round((sum(parts.map((q) => q.pts)) / all) * 100),
    i = RANKS.filter((r) => score >= r[0]).length - 1,
    next = RANKS[i + 1] || null;
  return {
    score,
    parts,
    rank: RANKS[i][1],
    level: i,
    next: next && { name: next[1], left: next[0] - score },
    win: [...parts].sort((a, c) => c.max - c.pts - (a.max - a.pts))[0],
  };
}
// ---- month so far against a full month of daily targets; each measure counts for a third.
// In someone's first month the targets start from their first logged day. ----
export function month(days: Days, tg: Targets) {
  const t = today(),
    d = parse(t),
    end = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
    one = addDays(t, 1 - d.getDate()),
    first = sorted(days)[0],
    from = first > one && first <= t ? first : one,
    done = diff(from, t) + 1,
    n = diff(from, t) + 1 + end - d.getDate(),
    st = [...Array(done)].map((_, i) => dayStats(days[addDays(t, -i)], tg));
  const rows: [name: string, val: number, aim: number, unit: string][] = [
    ['Activity', sum(st.map((s) => s.min)), 30 * n, ' min'],
    ['Intensity', sum(st.map((s) => s.im)), Math.round((tg.week * n) / 7), ' min'],
    ['Steps', sum(st.map((s) => s.steps || 0)), tg.steps * n, ''],
  ];
  const parts = rows.map(([name, val, aim, unit]) => ({ name, val, aim, unit, v: Math.min(1, val / aim) }));
  return {
    parts,
    pct: Math.round(avg(parts.map((q) => q.v)) * 100),
    time: Math.round((done / n) * 100),
    left: n - done,
  };
}
