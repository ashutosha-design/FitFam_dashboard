// Invented people for the sample mode. It lives in memory only and is never saved.
import { ACT, addDays, type Intensity, type MealName, parse, today, workoutKcal } from '../domain';
import type { Doc } from '../store/types';
import { FOODS } from './foods';

export function sampleFamily(): Record<string, Doc> {
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)],
    T = today(),
    out: Record<string, Doc> = {};
  const food = Object.fromEntries(FOODS.map((f) => [f.name, f]));
  const meal = (name: string, unit: string | null, qty: number, m: MealName, time: string) => {
    const f = food[name],
      [measure, grams] = f.units.find((u) => u[0] === unit) || f.units[0],
      g = grams * qty,
      k = g / 100;
    return {
      name,
      unit: measure,
      qty,
      g,
      meal: m,
      time,
      q: f.quality,
      kcal: Math.round(f.per[0] * k),
      p: +(f.per[1] * k).toFixed(1),
      c: +(f.per[2] * k).toFixed(1),
      f: +(f.per[3] * k).toFixed(1),
      fi: +(f.per[4] * k).toFixed(1),
    };
  };
  const people = [
    {
      id: 'demo-a',
      name: 'Asha',
      dob: '1986-04-12',
      gender: 'Female',
      height: 162,
      targetWeight: 64,
      primaryGoal: 'Weight loss',
      activity: 'Light',
      level: 'Intermediate',
      goals: ['Weight reduction', 'Flexibility & mobility'],
      kcalTarget: 1420,
      plan: { mode: 'lose', pace: 0.35, start: addDays(T, -74), kg: 71.5, p: 94, c: 162, f: 44, fi: 20 },
      kg: 71.5,
      drift: -0.055,
      hr: 68,
    },
    {
      id: 'demo-r',
      name: 'Rohan',
      dob: '1983-09-02',
      gender: 'Male',
      height: 175,
      targetWeight: 76,
      primaryGoal: 'Endurance',
      activity: 'Moderate',
      level: 'Intermediate',
      goals: ['Strength', 'Longevity'],
      kg: 80,
      drift: -0.03,
      hr: 62,
    },
  ];
  people.forEach((p, pi) => {
    const { id, kg, drift, hr, ...rest } = p;
    out['profiles/' + id] = { ...rest, targetDate: addDays(T, 75), createdAt: pi };
    for (let i = 74; i >= 0; i--) {
      const date = addDays(T, -i),
        n = 74 - i,
        d: Doc = { pid: id, date },
        dow = parse(date).getDay(),
        w = kg + drift * n + (rnd() - 0.5) * 0.5;
      if (dow === 1 || dow === 4 || i === 0) d.kg = +w.toFixed(1);
      if (n % 28 === 4 || i === 3)
        d.body = {
          waist: +(88 + pi * 3 - n * 0.05).toFixed(1),
          hip: +(101 - n * 0.03).toFixed(1),
          chest: 94,
          arm: 29.5,
          thigh: +(56 - n * 0.015).toFixed(1),
          fat: +(31 - pi * 5 - n * 0.025).toFixed(1),
          muscle: +(25 + pi * 5 + n * 0.008).toFixed(1),
        };
      d.steps = Math.round(4500 + (pi % 2) * 1800 + rnd() * 6500);
      d.rhr = Math.round(hr - n * 0.05 + rnd() * 3);
      d.water = Math.round((1.3 + rnd() * 1.5) * 4) * 250;
      d.sleep = {
        bed: pick(['22:30', '22:50', '23:15', '23:40']),
        wake: pick(['06:00', '06:20', '06:45']),
        quality: pick([3, 4, 4, 5]),
        wakes: pick([0, 1, 1, 2]),
      };
      const plan: (string | null)[] = [
          ['yoga', 'surya', null],
          ['walk', 'home_strength', 'zumba'],
          ['run', 'gym_strength', 'treadmill'],
        ][pi === 2 ? 0 : pi === 1 ? 2 : 1],
        type = i < 3 ? plan[i % 2] : rnd() < 0.68 ? pick(plan) : null;
      if (type) {
        const a = ACT[type],
          min = pick([25, 30, 35, 45]),
          inten: Intensity =
            type === 'run' || type === 'zumba' ? 'vigorous' : a.kind === 'mobility' ? 'low' : 'moderate',
          o: Doc = {
            type,
            min,
            intensity: inten,
            start: pick(['06:40', '07:10', '18:30']),
            kcal: workoutKcal(type, inten, min, w),
          };
        if (type === 'walk') o.km = +(min * 0.092).toFixed(2);
        if (type === 'treadmill') o.km = +(min * 0.1).toFixed(2);
        if (type === 'run') o.km = +(min / (6.7 - n * 0.012)).toFixed(2);
        if (type === 'surya') o.rounds = 12;
        if (a.kind === 'strength')
          o.sets = {
            a: { ex: 'Squat', reps: 12, kg: pi === 1 ? 50 : 10 },
            b: { ex: 'Push-up', reps: 8 + Math.floor(n / 9), kg: 0 },
            c: { ex: 'Row', reps: 12, kg: pi === 1 ? 30 : 7.5 },
          };
        d.workouts = { w1: o };
      }
      if (!type && i > 3 && n % 2) d.rest = true;
      if (dow === 2 && i > 5) d.fast = true;
      d.practice = {
        breath: i > 0 && i < 6,
        zazen: i > 0 && (n % 9 === 2 || i === 2),
        taiso: i > 0 && i < 9,
        forest: dow === 0 && i < 20,
        hara: i < 30 && n % 3 === 0,
      };
      if (i < 40 && n % 5 === 1)
        d.workouts = {
          w1: {
            type: 'iwt',
            min: 30,
            intensity: 'moderate',
            start: '07:00',
            km: 2.9,
            kcal: workoutKcal('iwt', 'moderate', 30, w),
          },
        };
      if (i < 40) {
        const m = [
          meal(
            pick(['Poha', 'Idli', 'Besan chilla', 'Oats, cooked in water']),
            null,
            pick([1, 2]),
            'Breakfast',
            '08:30',
          ),
          meal('Tea with milk and sugar', 'cup', 1, 'Breakfast', '08:35'),
        ];
        if (i || new Date().getHours() >= 13)
          m.push(
            meal('Roti / chapati, plain', 'medium roti', 2, 'Lunch', '13:15'),
            meal(pick(['Dal tadka, toor', 'Rajma masala', 'Chole / chana masala']), 'katori', 1.5, 'Lunch', '13:15'),
            meal('Curd, plain', 'katori', 1, 'Lunch', '13:15'),
          );
        if (i)
          m.push(
            meal(pick(['Apple', 'Banana', 'Guava']), null, 1, 'Snacks', '17:00'),
            meal('Almonds', 'almond', 8, 'Snacks', '17:00'),
            meal('Rice, white, cooked', 'katori', 1.5, 'Dinner', '20:30'),
            meal(
              pick(['Palak paneer', 'Chicken curry, home style', 'Mixed vegetable sabzi']),
              null,
              1,
              'Dinner',
              '20:30',
            ),
            meal('Milk, toned', 'cup', 1, 'Dinner', '21:30'),
          );
        d.meals = Object.fromEntries(m.map((x, j) => ['m' + j, x]));
      }
      out[`days/${id}_${date}`] = d;
    }
  });
  const G = (id: string, pid: string, g: Doc) => {
    out['goals/' + id] = { pid, startDate: addDays(T, -74), ...g };
  };
  G('g1', 'demo-a', { type: 'weight', title: 'Reach 64 kg', start: 71.5, target: 64, date: addDays(T, 75) });
  G('g2', 'demo-a', {
    type: 'reps',
    title: '20 push-ups in one go',
    exercise: 'Push-up',
    start: 5,
    target: 20,
    date: addDays(T, 40),
  });
  out['foods/whey'] = {
    name: 'Sample whey isolate, chocolate',
    unit: 'scoop',
    g: 33,
    per: [369.697, 75.758, 9.091, 3.03, 0],
    q: 'p',
  };
  G('g3', 'demo-a', { type: 'sessions', title: '100 workout sessions', start: 0, target: 100, date: addDays(T, 120) });
  G('g4', 'demo-a', {
    type: 'weekly',
    title: 'Exercise four days every week',
    start: 0,
    target: 4,
    date: addDays(T, 75),
  });
  G('g5', 'demo-r', {
    type: 'run',
    title: '10 km under 60 minutes',
    km: 10,
    start: 68,
    target: 60,
    date: addDays(T, 60),
  });
  G('g6', 'demo-r', { type: 'rhr', title: 'Resting heart rate at 58', start: 64, target: 58, date: addDays(T, 60) });
  return out;
}
