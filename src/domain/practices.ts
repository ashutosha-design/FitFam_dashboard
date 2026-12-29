import { diff, today } from './dates';
import { isActive, sleepOf } from './day';
import { linked, sorted } from './history';
import { canEatLess } from './targets';
import type { Day, Days, ISODate, Num, Profile } from './types';
import { items, num } from './util';

// ---- daily practices and awards ----
// Ticks are stored on the day as practice: { id: true }. Interval walks are ordinary workouts of type "iwt".
export interface Practice {
  id: string;
  name: string;
  how: string;
  phases?: [string, number][];
  rounds?: number;
  adult?: boolean;
}
export const PRACTICES: Practice[] = [
  {
    id: 'breath',
    name: 'Slow breathing',
    how: '5 minutes, in for 4 and out for 6',
    phases: [
      ['Breathe in', 4],
      ['Breathe out', 6],
    ],
    rounds: 30,
  },
  {
    id: 'zazen',
    name: 'Zazen',
    how: '10 minutes of quiet sitting',
    phases: [['Sit still, count your breaths', 600]],
    rounds: 1,
  },
  {
    id: 'iwt',
    name: 'Interval walk',
    how: '3 minutes easy, 3 brisk, 5 times',
    phases: [
      ['Easy pace', 180],
      ['Brisk pace', 180],
    ],
    rounds: 5,
  },
  { id: 'taiso', name: 'Radio Taiso', how: 'The 3-minute morning warm-up' },
  { id: 'forest', name: 'Shinrin-yoku', how: '20 slow minutes among trees, phone away' },
  { id: 'hara', name: 'Hara hachi bu', how: 'Stop eating when 80% full', adult: true },
];
export const did = (d: Partial<Day> | undefined, id: string) =>
  !!d && (id === 'iwt' ? items(d.workouts).some((w) => w.type === 'iwt') : !!d.practice?.[id]);
// row: days in a row. Otherwise a running total, with perWeek as the expected pace.
export interface Award {
  id: string;
  group: 'Mindfulness' | 'Japanese practices' | 'Fitness';
  k: string;
  name: string;
  how: string;
  tiers: number[];
  row?: boolean;
  perWeek?: number;
  adult?: boolean;
  test: (d: Day) => boolean;
}
const AWARDS: Award[] = [
  {
    id: 'calm',
    group: 'Mindfulness',
    k: '息',
    name: 'Calm Mind',
    how: 'Breathe or sit, days in a row',
    tiers: [7, 21, 60],
    row: true,
    test: (d) => did(d, 'breath') || did(d, 'zazen'),
  },
  {
    id: 'zazen',
    group: 'Mindfulness',
    k: '坐',
    name: 'Still Water',
    how: 'Zazen sittings',
    tiers: [10, 30, 100],
    perWeek: 7,
    test: (d) => did(d, 'zazen'),
  },
  {
    id: 'rest',
    group: 'Mindfulness',
    k: '眠',
    name: 'Deep Rest',
    how: 'Nights of 7 hours or more, in a row',
    tiers: [7, 21, 60],
    row: true,
    test: (d) => {
      const s = sleepOf(d);
      return !!s && s.h >= 7;
    },
  },
  {
    id: 'iwt',
    group: 'Japanese practices',
    k: '歩',
    name: 'Interval Walker',
    how: 'Interval walks, 4 a week',
    tiers: [12, 40, 100],
    perWeek: 4,
    test: (d) => did(d, 'iwt'),
  },
  {
    id: 'taiso',
    group: 'Japanese practices',
    k: '体',
    name: 'Morning Stamp Card',
    how: 'Radio Taiso, days in a row',
    tiers: [10, 30, 100],
    row: true,
    test: (d) => did(d, 'taiso'),
  },
  {
    id: 'forest',
    group: 'Japanese practices',
    k: '森',
    name: 'Forest Bather',
    how: 'Shinrin-yoku, once a week',
    tiers: [4, 12, 52],
    perWeek: 1,
    test: (d) => did(d, 'forest'),
  },
  {
    id: 'hara',
    group: 'Japanese practices',
    k: '八',
    name: 'Eight Parts Full',
    how: 'Days of hara hachi bu',
    tiers: [14, 50, 150],
    perWeek: 7,
    adult: true,
    test: (d) => did(d, 'hara'),
  },
  {
    id: 'streak',
    group: 'Fitness',
    k: '続',
    name: 'Unbroken',
    how: 'Active days in a row',
    tiers: [14, 30, 100],
    row: true,
    test: isActive,
  },
  {
    id: 'manpo',
    group: 'Fitness',
    k: '万',
    name: 'Manpo',
    how: 'Days of 10,000 steps',
    tiers: [10, 50, 200],
    perWeek: 7,
    test: (d) => (num(d.steps) || 0) >= 10000,
  },
];

export function awards(days: Days, p: Partial<Profile>, kg: Num) {
  const ks = sorted(days).filter((k) => k <= today()),
    adult = canEatLess(p, kg);
  return AWARDS.filter((a) => adult || !a.adult).map((a) => {
    const hits = ks.filter((k) => a.test(days[k])),
      got: { n: number; date: ISODate }[] = [],
      next1 = (x: ISODate, y: ISODate) => (a.id === 'streak' ? linked(days, x, y) : diff(x, y) === 1);
    let have = 0,
      prev: ISODate | null = null;
    for (const k of hits) {
      have = a.row && !(prev && next1(prev, k)) ? 1 : have + 1;
      prev = k;
      if (a.tiers[got.length] === have) got.push({ n: have, date: k });
    }
    if (a.row && prev && prev !== today() && !next1(prev, today())) have = 0;
    const next = a.tiers[got.length] ?? null,
      left = next == null ? 0 : next - have;
    return {
      ...a,
      got,
      have,
      next,
      left,
      away: next == null ? null : a.row ? left : Math.ceil((left / (a.perWeek ?? 7)) * 7),
    };
  });
}
