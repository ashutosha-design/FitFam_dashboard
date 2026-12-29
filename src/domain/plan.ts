import { addDays, diff, today } from './dates';
import { nutrition } from './day';
import { latest, series } from './history';
import { bmi, targets } from './targets';
import type { Day, Days, NutritionPlan, Num, PlanMode, Profile, Targets } from './types';
import { avg, num, sum } from './util';

// ---- nutrition plan: targets from a goal and a weekly pace, then a score for how it is going ----
const KCAL_KG = 7700; // about the energy in a kilo of body weight
// o: { mode: 'lose'|'keep'|'gain', pace: kg a week, target: kg, kcal: optional own number }
export interface PlanInput {
  mode: PlanMode;
  pace: number;
  target: Num;
  kcal?: Num;
}
export function makePlan(p: Profile, kg: number, o: PlanInput) {
  const tdee = targets(p, kg).tdee ?? 0,
    dir = { lose: -1, keep: 0, gain: 1 }[o.mode],
    low = Math.max(p.gender === 'Male' ? 1500 : 1200, tdee * 0.75);
  const wish = tdee + (dir * o.pace * KCAL_KG) / 7,
    k = num(o.kcal) || Math.round(Math.max(low, wish) / 10) * 10,
    real = (Math.abs(k - tdee) * 7) / KCAL_KG,
    right = dir * (k - tdee) > 0;
  const pro = Math.round(kg * { lose: 1.4, keep: 1.1, gain: 1.6 }[o.mode]),
    fat = Math.round((k * 0.28) / 9);
  const tb = bmi(o.target, p.height) ?? 99,
    bad = !dir
      ? ''
      : !o.target
        ? 'Enter a target weight.'
        : dir * (o.target - kg) <= 0
          ? `A target ${dir < 0 ? 'below' : 'above'} ${kg} kg fits this goal.`
          : dir < 0 && tb < 18.5
            ? 'That target is below a healthy weight for your height.'
            : k < (p.gender === 'Male' ? 1500 : 1200)
              ? 'That is too few calories to plan without a doctor.'
              : !right
                ? `Those calories would not ${dir < 0 ? 'lower' : 'raise'} your weight. You use about ${Math.round(tdee / 10) * 10} a day.`
                : '';
  return {
    kcal: k,
    p: pro,
    f: fat,
    c: Math.max(0, Math.round((k - pro * 4 - fat * 9) / 4)),
    fi: Math.round((k / 1000) * 14),
    tdee,
    bad,
    pace: dir ? real : 0,
    floor: dir < 0 && !num(o.kcal) && wish < low,
    date: dir && !bad ? addDays(today(), Math.ceil((Math.abs(o.target! - kg) / real) * 7)) : '',
  };
}
// 100 points a day. Going over on protein or fibre costs nothing. Fasting days and days with fewer than two foods are not scored.
export function foodScore(d: Day, tg: Targets): number | null {
  const n = nutrition(d);
  if (!tg.kcal || n.n < 2 || d.fast) return null;
  const near = (v: number, t: number | undefined, ok: number) =>
      t ? Math.max(0, 1 - Math.max(0, Math.abs(v / t - 1) - ok) * 2.5) : 1,
    reach = (v: number, t: number | undefined) => (t ? Math.min(1, v / (t * 0.9)) ** 2 : 1);
  return Math.round(
    40 * near(n.kcal, tg.kcal, 0.1) +
      30 * reach(n.p, tg.protein) +
      10 * reach(n.fi, tg.fibre) +
      10 * near(n.c, tg.carbs, 0.2) +
      10 * near(n.f, tg.fat, 0.2),
  );
}
// The last seven finished days, plus the weight trend since the plan began (up to four weeks).
/** For an adult with a plan and a calorie target. */
export function planReview(p: Profile & { plan: NutritionPlan }, days: Days, tg: Required<Targets> & { kcal: number }) {
  const q = p.plan,
    t = today(),
    ks = [...Array(7)].map((_, i) => addDays(t, i - 7)),
    list = ks.map((k) => ({
      k,
      fast: !!days[k]?.fast,
      score: k < q.start ? null : days[k] ? foodScore(days[k], tg) : null,
    })),
    on = list.filter((x) => x.score != null),
    N = on.map((x) => nutrition(days[x.k])),
    mean = (m: 'kcal' | 'p' | 'c' | 'f' | 'fi') => (N.length ? avg(N.map((n) => n[m])) : null);
  const ate = { kcal: mean('kcal'), p: mean('p'), c: mean('c'), f: mean('f'), fi: mean('fi') },
    food = on.length >= 3 ? avg(on.map((x) => x.score!)) : null,
    want = { lose: -1, keep: 0, gain: 1 }[q.mode] * (num(q.pace) || 0);
  const from = [q.start, addDays(t, -28)].sort()[1],
    s = series(days, (d) => num(d.kg), from, t),
    span = s.length ? diff(s[0].x, s[s.length - 1].x) : 0;
  let rate: number | null = null;
  if (s.length >= 3 && span >= 10) {
    const xs = s.map((z) => diff(s[0].x, z.x)),
      mx = avg(xs),
      my = avg(s.map((z) => z.y));
    rate = (sum(xs.map((x, i) => (x - mx) * (s[i].y - my))) / sum(xs.map((x) => (x - mx) ** 2))) * 7;
  }
  const wt = rate == null ? null : Math.max(0, 1 - Math.max(0, Math.abs(rate - want) - 0.1) / 0.6) * 100,
    score =
      food == null && wt == null ? null : Math.round(food == null ? wt! : wt == null ? food : food * 0.6 + wt * 0.4);
  const kg = latest(days, (d) => num(d.kg))?.y ?? 0,
    low = p.gender === 'Male' ? 1500 : 1200,
    r10 = (v: number) => Math.round(v / 10) * 10,
    off = ate.kcal == null ? 0 : ate.kcal / tg.kcal - 1,
    n0 = (v: number) => Math.round(v).toLocaleString('en-IN');
  let tip: string,
    to: number | null = null;
  if (food == null)
    tip = `Log food on ${3 - on.length} more ${3 - on.length === 1 ? 'day' : 'days'} to get your first review.`;
  else if (rate != null && q.mode !== 'gain' && rate < -Math.max(0.9, kg * 0.01)) {
    to = r10(Math.max(tg.kcal + 150, tg.kcal * 1.08));
    tip = `You are losing ${Math.abs(rate).toFixed(1)} kg a week, which is faster than is easy to keep. Eat a little more.`;
  } else if (Math.abs(off) > 0.1)
    tip = `You averaged ${n0(Math.abs(ate.kcal! - tg.kcal))} kcal ${off > 0 ? 'over' : 'under'} your target. ${off > 0 ? 'Trim one snack or a spoon of oil at each meal.' : 'Add a glass of milk, a banana or a handful of nuts.'}`;
  else if (rate != null && Math.abs(rate - want) > 0.2 && Math.abs(rate) < Math.abs(want) + 1) {
    const down = rate > want,
      k = r10(down ? Math.min(tg.kcal, ate.kcal!) - 100 : Math.max(tg.kcal, ate.kcal!) + 100);
    if (!down || k >= low) to = k;
    tip = `Your eating matches the plan, but weight is ${rate > 0.05 ? 'rising' : rate < -0.05 ? 'falling' : 'steady'}${Math.abs(rate) > 0.05 ? ` by ${Math.abs(rate).toFixed(2)} kg a week` : ''}. ${to ? `Try ${to.toLocaleString('en-IN')} kcal.` : 'You are at the lowest safe calories, so add a 20-minute walk instead.'}`;
  } else if (ate.p! < tg.protein * 0.85)
    tip = `Protein is ${n0(tg.protein - ate.p!)} g short a day. A scoop of whey, paneer, eggs or dal covers it.`;
  else if (ate.fi! < tg.fibre * 0.75)
    tip = `Fibre is ${n0(tg.fibre - ate.fi!)} g short a day. Add a fruit and a bowl of salad or sprouts.`;
  else tip = 'Everything lines up. Keep doing exactly this.';
  return {
    list,
    scored: on.length,
    ate,
    food,
    rate,
    want,
    weight: wt,
    score,
    status:
      score == null ? 'Collecting data' : score >= 85 ? 'On track' : score >= 65 ? 'Nearly there' : 'Needs attention',
    tip,
    to,
  };
}
