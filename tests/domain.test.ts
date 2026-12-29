import { beforeEach, describe, expect, it } from 'vitest';
import {
  addDays,
  age,
  bmiBand,
  diff,
  foodScore,
  goalState,
  health,
  makePlan,
  type Profile,
  sleepOf,
  streak,
  targets,
  weekStart,
} from '../src/domain';
import { freeze, log, run } from './helpers';

const adult: Profile = { name: 'A', dob: '1986-04-12', gender: 'Female', height: 162, activity: 'Light' };
beforeEach(() => void freeze());

describe('dates', () => {
  it('counts across months and leap days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(diff('2026-12-29', '2027-03-01')).toBe(62);
  });
  it('starts the week on Monday', () => {
    expect(weekStart('2026-12-29')).toBe('2026-12-28');
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
  });
  it('gives the age on the day', () => {
    expect(age('1986-12-29')).toBe(40);
    expect(age('1986-12-30')).toBe(39);
  });
});

describe('streak', () => {
  it('keeps going when today is not logged yet', () => {
    expect(streak(log({ '2026-12-27': { workouts: run() }, '2026-12-28': { workouts: run() } }))).toBe(2);
  });
  it('is bridged by a recovery day, which adds nothing itself', () => {
    const days = log({
      '2026-12-26': { workouts: run() },
      '2026-12-27': { rest: true },
      '2026-12-28': { workouts: run() },
    });
    expect(streak(days)).toBe(2);
  });
  it('breaks on an empty day', () => {
    expect(streak(log({ '2026-12-26': { workouts: run() }, '2026-12-28': { workouts: run() } }))).toBe(1);
  });
});

describe('sleep', () => {
  it('handles a night that crosses midnight', () => {
    expect(sleepOf({ sleep: { bed: '22:45', wake: '06:15' } })?.h).toBeCloseTo(7.5);
  });
  it('uses the score from a watch as it is', () => {
    expect(sleepOf({ sleep: { hours: 7, score: 81 } })?.score).toBe(81);
  });
});

describe('targets', () => {
  it('gives no calorie target to anyone under 18', () => {
    const child = targets({ ...adult, dob: '2014-01-01' }, 40);
    expect(child.minor).toBe(true);
    expect(child.kcal).toBeNull();
  });
  it('uses the Asian Indian BMI cut-offs', () => {
    expect(bmiBand(22)).not.toBe(bmiBand(24));
  });
});

describe('nutrition plan', () => {
  it('never goes below the safe number of calories', () => {
    expect(makePlan(adult, 50, { mode: 'lose', pace: 0.75, target: 49 }).kcal).toBeGreaterThanOrEqual(1200);
  });
  it('refuses a target below a healthy weight', () => {
    expect(makePlan(adult, 60, { mode: 'lose', pace: 0.5, target: 40 }).bad).toBeTruthy();
  });
  it('does not score a fasting day', () => {
    const meal = {
      name: 'Dal',
      qty: 1,
      unit: 'katori',
      meal: 'Lunch' as const,
      kcal: 700,
      p: 40,
      c: 80,
      f: 20,
      fi: 12,
      g: 150,
      q: 'h' as const,
    };
    const day = log({ '2026-12-28': { meals: { a: meal, b: meal } } })['2026-12-28'];
    const T = targets({ ...adult, kcalTarget: 1420 }, 67);
    expect(foodScore(day, T)).toBeGreaterThan(0);
    expect(foodScore({ ...day, fast: true }, T)).toBeNull();
  });
});

describe('goals', () => {
  it('reads the best run over the distance, scaled to it', () => {
    const days = log({ '2026-12-20': { workouts: run(30, 5) }, '2026-12-22': { workouts: run(66, 11) } });
    const s = goalState({ type: 'run', km: 10, start: 70, target: 58 }, days);
    expect(s.cur).toBeCloseTo(60);
    expect(s.status).toBe('In progress');
  });
  it('is reached downwards for weight loss', () => {
    const days = log({ '2026-12-28': { kg: 63.9 } });
    expect(goalState({ type: 'weight', start: 71, target: 64 }, days).status).toBe('Achieved');
  });
});

it('gives a health score between 0 and 100, even with nothing logged', () => {
  const h = health(adult, {}, [], targets(adult, null));
  expect(h.score).toBeGreaterThanOrEqual(0);
  expect(h.score).toBeLessThanOrEqual(100);
});
