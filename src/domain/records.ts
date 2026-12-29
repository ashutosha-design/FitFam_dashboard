import { diff, pad, today } from './dates';
import { dayStats, perfectFood, perfectMove } from './day';
import { repsOf } from './goals';
import { runs, series, sorted } from './history';
import type { Day, Days, ISODate, Num, Targets } from './types';
import { items, num } from './util';

export interface PersonalRecord {
  label: string;
  value: string;
  date: ISODate;
}
export function records(days: Days, tg: Targets): PersonalRecord[] {
  const ks = sorted(days).filter((k) => k <= today()),
    out: PersonalRecord[] = [];
  const best = (label: string, f: (d: Day) => Num, fmt: (v: number) => string, low?: boolean) => {
    let b: { v: number; k: ISODate } | null = null;
    for (const k of ks) {
      const v = f(days[k]);
      if (v != null && v > 0 && (!b || (low ? v < b.v : v > b.v))) b = { v, k };
    }
    if (b) out.push({ label, value: fmt(b.v), date: b.k });
  };
  const ws = (d: Day) => items(d.workouts),
    mx = (a: number[]) => (a.length ? Math.max(...a) : null),
    mn = (a: number[]) => (a.length ? Math.min(...a) : null);
  const mmss = (m: number) => `${Math.floor(m)}:${pad(Math.floor((m % 1) * 60 + 1e-6))}`;
  for (const km of [1, 5, 10])
    best(
      `Fastest ${km} km`,
      (d) =>
        mn(
          ws(d)
            .filter((w) => ['run', 'treadmill'].includes(w.type) && (w.km || 0) >= km * 0.995 && !!w.min)
            .map((w) => (w.min! / w.km!) * km),
        ),
      (v) => mmss(v) + ' min',
      true,
    );
  best(
    'Longest distance',
    (d) => mx(ws(d).map((w) => w.km || 0)),
    (v) => v.toFixed(1) + ' km',
  );
  best(
    'Longest workout',
    (d) => mx(ws(d).map((w) => w.min || 0)),
    (v) => Math.round(v) + ' min',
  );
  best(
    'Heaviest lift',
    (d) =>
      mx(
        ws(d)
          .flatMap((w) => items(w.sets))
          .map((s) => +s.kg || 0),
      ),
    (v) => v + ' kg',
  );
  best(
    'Most push-ups in one set',
    (d) => mx(ws(d).flatMap((w) => repsOf(w, 'push-up'))),
    (v) => v + ' reps',
  );
  best(
    'Most steps in a day',
    (d) => num(d.steps),
    (v) => v.toLocaleString('en-IN'),
  );
  best(
    'Lowest resting heart rate',
    (d) => num(d.rhr),
    (v) => v + ' bpm',
    true,
  );
  const bs = runs(days).reduce((b, r) => (r.n > b.n ? r : b), { k: '', n: 0 });
  if (bs.n) out.push({ label: 'Longest streak', value: bs.n + (bs.n === 1 ? ' day' : ' days'), date: bs.k });
  const drop = (f: (d: Day) => Num, span: number, label: string, unit: string) => {
    const s = series(days, f, null, today());
    let b: { v: number; k: ISODate } | null = null;
    for (let i = 1; i < s.length; i++)
      for (let j = i - 1; j >= 0 && diff(s[j].x, s[i].x) <= span; j--) {
        const v = s[j].y - s[i].y;
        if (v > 0 && (!b || v > b.v)) b = { v, k: s[i].x };
      }
    if (b) out.push({ label, value: b.v.toFixed(1) + ' ' + unit, date: b.k });
  };
  if (!tg.minor) {
    drop((d) => num(d.kg), 7, 'Most weight lost in a week', 'kg');
    drop((d) => num(d.body?.waist), 31, 'Most waist lost in a month', 'cm');
  }
  const st = ks.map((k) => [k, dayStats(days[k], tg)] as const);
  const pf = st.filter(([, s]) => perfectFood(s, tg)),
    pm = st.filter(([, s]) => perfectMove(s, tg));
  if (pf.length) out.push({ label: 'Perfect nutrition days', value: String(pf.length), date: pf[pf.length - 1][0] });
  if (pm.length) out.push({ label: 'Perfect workout days', value: String(pm.length), date: pm[pm.length - 1][0] });
  return out;
}
