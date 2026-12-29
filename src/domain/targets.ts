import { parse } from './dates';
import type { Num, Profile, Targets } from './types';
import { num } from './util';

export const age = (dob: string | undefined) => {
  if (!dob) return null;
  const b = parse(dob),
    n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
};
export const bmi = (kg: Num, cm: Num) => (kg && cm ? kg / (cm / 100) ** 2 : null);
export const bmiBand = (b: number | null) =>
  b == null ? '' : b < 18.5 ? 'Underweight' : b < 23 ? 'Healthy range' : b < 27.5 ? 'Above healthy range' : 'High';

export function targets(p: Partial<Profile>, kg: Num): Targets {
  const a = age(p.dob),
    minor = a != null && a < 18;
  const t = {
    steps: num(p.stepTarget) || 8000,
    water: num(p.waterTarget) || (minor ? 1.8 : 2.5),
    sleep: minor ? 9 : 8,
    week: 150,
    minor,
  };
  if (minor || !kg || !p.height || a == null) return { ...t, kcal: num(p.kcalTarget) };
  const bmr = 10 * kg + 6.25 * p.height - 5 * a + (p.gender === 'Male' ? 5 : p.gender === 'Female' ? -161 : -78);
  const tdee =
    bmr *
    (({ Sedentary: 1.2, Light: 1.375, Moderate: 1.55, 'Very active': 1.725 } as Record<string, number>)[
      p.activity ?? ''
    ] || 1.375);
  const under = (bmi(kg, p.height) ?? 99) < 18.5;
  let k = tdee;
  if (p.primaryGoal === 'Weight loss' && !under)
    k = Math.max(tdee - 500, tdee * 0.78, p.gender === 'Male' ? 1500 : 1200);
  if (p.primaryGoal === 'Muscle gain' || under) k = tdee + 250;
  k = num(p.kcalTarget) || Math.round(k / 10) * 10;
  const protein = Math.round(
    kg * (p.primaryGoal === 'Muscle gain' ? 1.6 : p.primaryGoal === 'Weight loss' ? 1.4 : 1.1),
  );
  const fat = Math.round((k * 0.28) / 9);
  const q = p.plan,
    pro = num(q?.p) ?? protein,
    fa = num(q?.f) ?? fat;
  return {
    ...t,
    kcal: k,
    tdee: Math.round(tdee),
    protein: pro,
    fat: fa,
    carbs: num(q?.c) ?? Math.max(0, Math.round((k - pro * 4 - fa * 9) / 4)),
    fibre: num(q?.fi) ?? Math.round((k / 1000) * 14),
  };
}

export const canEatLess = (p: Partial<Profile>, kg: Num) => {
  const a = age(p.dob),
    b = bmi(kg, p.height);
  return !(a != null && a < 18) && !(b != null && b < 18.5);
};
