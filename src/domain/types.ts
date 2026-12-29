/** ISO calendar date, e.g. "2026-12-29". */
export type ISODate = string;
/** Saved numbers may be blank: null marks a value that was cleared. */
export type Num = number | null | undefined;
/** Entries are kept by id. A null marks one that was deleted. */
export type Entries<T> = Record<string, T | null>;
export type WithId<T> = T & { id: string };

export type Intensity = 'low' | 'moderate' | 'vigorous';
export type FoodQuality = 'h' | 'o' | 'p';
export type MealName = 'Breakfast' | 'Lunch' | 'Snacks' | 'Dinner';

export interface WorkoutSet {
  ex: string;
  reps: number;
  kg: number;
}

export interface Workout {
  type: string;
  min: Num;
  intensity: Intensity;
  kcal?: Num;
  start?: string;
  km?: Num;
  hr?: Num;
  rounds?: Num;
  link?: string;
  notes?: string;
  equip?: string;
  muscles?: Record<string, boolean>;
  sets?: Entries<WorkoutSet>;
  /** Set when it came from a watch file. */
  src?: string;
}

export interface Meal {
  name: string;
  qty: number;
  unit: string;
  g: number;
  meal: MealName;
  time?: string;
  q: FoodQuality;
  kcal: number;
  p: number;
  c: number;
  f: number;
  fi: number;
}

export interface Supplement {
  name: string;
  dose?: string;
  time?: string;
}

export interface Sleep {
  bed?: string;
  wake?: string;
  quality?: Num;
  wakes?: Num;
  /** A watch's own score, used instead of our estimate. */
  score?: Num;
  hours?: Num;
  notes?: string;
  src?: string;
}

export type BodyPart = 'fat' | 'muscle' | 'waist' | 'chest' | 'hip' | 'arm' | 'thigh';

export interface Day {
  pid: string;
  date: ISODate;
  workouts?: Entries<Workout>;
  meals?: Entries<Meal>;
  supplements?: Entries<Supplement>;
  sleep?: Sleep | null;
  body?: Partial<Record<BodyPart, Num>>;
  notes?: { food?: string; body?: string };
  practice?: Record<string, boolean>;
  kg?: Num;
  steps?: Num;
  rhr?: Num;
  /** Intensity minutes read from a watch. */
  im?: Num;
  /** Millilitres. */
  water?: Num;
  /** Recovery day. */
  rest?: boolean;
  /** Fasting day. */
  fast?: boolean;
}
export type Days = Record<ISODate, Day>;

export type PlanMode = 'lose' | 'keep' | 'gain';
export interface NutritionPlan {
  mode: PlanMode;
  /** kg a week */
  pace: number;
  start: ISODate;
  kg: number;
  p: number;
  c: number;
  f: number;
  fi: number;
}

export interface Profile {
  name: string;
  dob?: ISODate;
  gender?: string;
  height?: Num;
  targetWeight?: Num;
  targetDate?: ISODate;
  primaryGoal?: string;
  activity?: string;
  level?: string;
  goals?: string[];
  bodyType?: string;
  stepTarget?: Num;
  kcalTarget?: Num;
  waterTarget?: Num;
  medical?: string;
  plan?: NutritionPlan | null;
  createdAt?: number;
}

export type GoalType = 'run' | 'sessions' | 'weight' | 'reps' | 'rhr' | 'weekly' | 'steps' | 'waist' | 'custom';
export interface Goal {
  pid: string;
  type: GoalType;
  title: string;
  km?: Num;
  exercise?: string;
  unit?: string;
  start?: Num;
  target: Num;
  date?: ISODate;
  manual?: Num;
  startDate?: ISODate;
  achievedOn?: ISODate | null;
}

/** [kcal, protein, carbs, fat, fibre] per 100 g */
export type Per100g = [number, number, number, number, number];

/** A product saved from its label. Shared by the whole family. */
export interface Product {
  name: string;
  brand?: string;
  unit: string;
  g: number;
  per: Per100g;
  q: FoodQuality;
}

export interface Targets {
  steps: number;
  water: number;
  sleep: number;
  /** Intensity minutes a week. */
  week: number;
  minor: boolean;
  kcal: number | null;
  /** The rest are only known for adults with a weight, height and date of birth. */
  tdee?: number;
  protein?: number;
  fat?: number;
  carbs?: number;
  fibre?: number;
}

export interface Point {
  x: ISODate;
  y: number;
}
