import { activity } from './activities';
import { addDays, diff, today } from './dates';
import { dayStats, isActive } from './day';
import { latest, series, streak, weightTrend } from './history';
import type { Days, Profile, Targets } from './types';
import { avg, items, num, sum } from './util';

export interface Tip {
  title: string;
  text: string;
  go: string;
}
export function fitness(days: Days, tg: Targets) {
  const ks = [...Array(7)].map((_, i) => addDays(today(), -i)),
    st = ks.map((k) => dayStats(days[k], tg));
  const parts: [string, number, string, number][] = [],
    im = sum(st.map((s) => s.im)),
    act = ks.filter((k) => isActive(days[k])).length;
  if (Object.keys(days).length) {
    parts.push(['Activity', Math.min(1, im / tg.week), `${im} intensity minutes, aim for ${tg.week}`, 0.4]);
    parts.push(['Consistency', Math.min(1, act / 5), `${act} active ${act === 1 ? 'day' : 'days'}, aim for 5`, 0.25]);
  }
  const sl = st.map((s) => s.sleep).filter((s) => s != null);
  if (sl.length)
    parts.push(['Sleep', avg(sl.map((s) => s.score)) / 100, `${avg(sl.map((s) => s.h)).toFixed(1)} h a night`, 0.2]);
  const fd = st.filter((s) => s.food.n && tg.kcal);
  if (fd.length)
    parts.push([
      'Nutrition',
      avg(fd.map((s) => Math.max(0, 1 - Math.max(0, Math.abs(s.food.kcal / tg.kcal! - 1) - 0.1) * 2))),
      `${Math.round(avg(fd.map((s) => s.food.kcal))).toLocaleString('en-IN')} kcal a day`,
      0.15,
    ]);
  return {
    parts,
    score: parts.length ? Math.round((sum(parts.map((p) => p[1] * p[3])) / sum(parts.map((p) => p[3]))) * 100) : null,
    im,
    act,
  };
}

export function advice(p: Profile, days: Days, tg: Targets): Tip[] {
  const t = today(),
    f = fitness(days, tg),
    st = [...Array(7)].map((_, i) => dayStats(days[addDays(t, -i)], tg)),
    out: (Tip & { pr: number })[] = [];
  const add = (pr: number, title: string, text: string, go: string) => out.push({ pr, title, text, go });
  const wk = Object.keys(days).filter((k) => k > addDays(t, -7) && k <= t);
  const kinds = new Set(wk.flatMap((k) => items(days[k].workouts)).map((w) => activity(w.type).kind));
  const strength = wk.filter((k) => items(days[k].workouts).some((w) => activity(w.type).kind === 'strength')).length;
  const sl = st.map((s) => s.sleep).filter((s) => s != null),
    fd = st.filter((s) => s.food.n >= 2 && !s.fast),
    rest = !!days[t]?.rest;
  const med = p.medical ? ' Keep it within what your doctor has cleared.' : '';
  if (wk.length && f.im < tg.week) {
    const left = tg.week - f.im;
    add(
      left > 75 ? 9 : 6,
      `${left} intensity minutes to go`,
      `The last 7 days add up to ${f.im} of ${tg.week}. ${left <= 40 ? 'One brisk walk covers it.' : `Try ${Math.ceil(left / 30)} brisk 30-minute sessions.`}${med}`,
      'log-workout',
    );
  }
  if (f.im >= tg.week)
    add(
      3,
      'Weekly activity target met',
      `${f.im} intensity minutes in 7 days. ${strength < 2 ? 'Add a strength session for balance.' : 'Keep one easy day so your body recovers.'}`,
      'progress',
    );
  if (wk.length >= 3 && strength < 2)
    add(
      5,
      strength ? 'One more strength session' : 'Add some strength work',
      `Two strength days a week help keep muscle and bone. Bodyweight squats, push-ups and planks at home count.${med}`,
      'log-workout',
    );
  if (wk.length >= 3 && !kinds.has('mobility'))
    add(
      3,
      'Loosen up for three minutes',
      'No mobility work logged this week. Radio Taiso or a few rounds of Suryanamaskar would do it.',
      'goals',
    );
  if (sl.length >= 3 && avg(sl.map((s) => s.h)) < tg.sleep - 1)
    add(
      8,
      'Sleep is running short',
      `You average ${avg(sl.map((s) => s.h)).toFixed(1)} h. Aim for about ${tg.sleep} h: move bedtime 30 minutes earlier tonight.`,
      'log-sleep',
    );
  if (fd.length >= 2 && tg.protein && avg(fd.map((s) => s.food.p)) < tg.protein * 0.8)
    add(
      7,
      'Eat a little more protein',
      `You average ${Math.round(avg(fd.map((s) => s.food.p)))} g against ${tg.protein} g. Dal, curd, paneer, eggs or soya chunks close the gap.`,
      'log-food',
    );
  if (fd.length >= 2 && tg.fibre && avg(fd.map((s) => s.food.fi)) < tg.fibre * 0.7)
    add(
      4,
      'More fibre on the plate',
      `About ${Math.round(avg(fd.map((s) => s.food.fi)))} g a day against ${tg.fibre} g. Add a fruit and a bowl of salad or sprouts.`,
      'log-food',
    );
  const h = new Date().getHours(),
    w = st[0].water;
  if (h >= 14 && w > 0 && w < tg.water * 0.5)
    add(5, 'Drink some water', `${w.toFixed(1)} of ${tg.water} litres so far today.`, 'log-food');
  const tr = weightTrend(days, p);
  if (tr && !tg.minor && tr.perWeek < -1)
    add(
      10,
      'You are losing weight quickly',
      `About ${Math.abs(tr.perWeek).toFixed(1)} kg a week. A steady 0.25 to 0.75 kg is easier to keep. Eat a little more, and see a doctor if this is not planned.`,
      'log-food',
    );
  const lw = latest(days, (d) => num(d.kg));
  if (!tg.minor && lw && diff(lw.x, t) > 9)
    add(5, 'Time for a weigh-in', `Your last one was ${diff(lw.x, t)} days ago.`, 'log-body');
  const lb = latest(days, (d) => (d.body && Object.values(d.body).some((v) => num(v) != null) ? 1 : null));
  if (!tg.minor && lb && diff(lb.x, t) > 31)
    add(4, 'Retake your measurements', 'It has been over a month since the tape measure came out.', 'log-body');
  const rh = series(days, (d) => num(d.rhr), addDays(t, -28), t);
  if (rh.length >= 10) {
    const a = avg(rh.slice(-3).map((r) => r.y)),
      b = avg(rh.slice(0, -3).map((r) => r.y));
    if (a > b + 6)
      add(
        8,
        'Take it easy today',
        `Resting heart rate is about ${Math.round(a - b)} bpm above your usual. Choose rest or a gentle walk, and seek advice if you feel unwell.`,
        'log-sleep',
      );
  }
  const sk = streak(days);
  if (sk >= 2 && !isActive(days[t]))
    add(6, `Keep your ${sk}-day streak`, 'Ten minutes of any activity today is enough.', 'log-workout');
  if (rest) {
    for (let i = out.length; i--;) if (out[i].go === 'log-workout') out.splice(i, 1);
    add(9, 'Recover well today', 'An easy stroll, ten minutes of slow breathing and an early night all help.', 'goals');
  } else if (!wk.length)
    add(9, 'Log your first activity this week', 'Start small: a 15-minute walk counts.', 'log-workout');
  return out.sort((a, b) => b.pr - a.pr).slice(0, 3);
}
