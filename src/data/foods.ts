import type { FoodQuality, Per100g, Product } from '../domain';
import table from './foods.json';

/** Where the numbers come from. */
export const SOURCE = { everyday: 0, ifct2017: 1, indianNutrientDatabank: 2, ownLabel: 3 } as const;

export interface Food {
  name: string;
  /** Other names it can be found by. */
  aliases: string;
  category: string;
  per: Per100g;
  /** [unit, grams] */
  units: [string, number][];
  quality: FoodQuality;
  source: number;
  /** Set for products saved from a label. */
  productId?: string;
}

type Row = [string, string, string, Per100g, [string, number][], FoodQuality, number];

export const FOODS: Food[] = (table as unknown as Row[]).map(
  ([name, aliases, category, per, units, quality, source]) => ({
    name,
    aliases,
    category,
    per,
    units,
    quality,
    source,
  }),
);

export const productAsFood = (p: Product & { id: string }): Food => ({
  name: p.name,
  aliases: (p.brand || '') + ' my product label',
  category: 'My products',
  per: p.per,
  units: [[p.unit || 'serving', +p.g || 100]],
  quality: p.q || 'p',
  source: SOURCE.ownLabel,
  productId: p.id,
});

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Every word must match. Own products and everyday foods come first. */
export function searchFoods(foods: Food[], query: string): Food[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const hits: { score: number; food: Food }[] = [];
  foods.forEach((food, i) => {
    const name = norm(food.name);
    const all = name + ' ' + norm(food.aliases);
    if (!words.every((w) => all.includes(w))) return;
    let score = food.source === SOURCE.ownLabel ? 12 : food.source === SOURCE.everyday ? 4 : 0;
    if (name.startsWith(words[0])) score += 4;
    if (words.every((w) => (' ' + name).includes(' ' + w))) score += 3;
    else if (words.every((w) => (' ' + all).includes(' ' + w))) score += 1.5;
    if (/raw\)/.test(food.name)) score -= 3;
    hits.push({ score: score - (food.source === SOURCE.everyday ? i / 2000 : name.length / 60), food });
  });
  return hits
    .sort((a, b) => b.score - a.score)
    .slice(0, 25)
    .map((h) => h.food);
}

/** The food's own measures, then grams, and millilitres or a plain cup where they make sense. */
export function unitsOf(f: Food): [string, number][] {
  const own = f.units.map((u) => u[0]);
  const hasMeasure =
    f.source === SOURCE.ownLabel ||
    own.some((u) => u === 'cup' || u.startsWith('katori') || /piece|egg|slice|small|medium/.test(u));
  const units: [string, number][] = [...f.units, ['grams', 1]];
  if (f.category === 'Drinks' || /milk|lassi|buttermilk/i.test(f.name)) units.push(['ml', 1]);
  if (!hasMeasure) units.push(['cup (about 200 g)', 200]);
  return units;
}

export function portionOf(f: Food, unit: number, qty: number) {
  const u = unitsOf(f)[unit] || ['grams', 1];
  const g = (qty || 0) * u[1];
  const k = g / 100;
  const r = (x: number) => Math.round(x * k * 10) / 10;
  return {
    unit: u[0],
    g: Math.round(g * 10) / 10,
    kcal: Math.round(f.per[0] * k),
    p: r(f.per[1]),
    c: r(f.per[2]),
    f: r(f.per[3]),
    fi: r(f.per[4]),
  };
}
