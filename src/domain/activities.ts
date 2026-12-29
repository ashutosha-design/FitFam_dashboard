import type { Intensity, Workout } from './types';

// MET values follow the Compendium of Physical Activities: [low, moderate, vigorous]
export type Place = 'Home' | 'Gym' | 'Outdoor';
export type Kind = 'strength' | 'cardio' | 'mobility';
export interface Activity {
  id: string;
  name: string;
  place: Place;
  met: [number, number, number];
  kind: Kind;
}

const TABLE: [string, string, Place, [number, number, number], Kind][] = [
  ['home_strength', 'Strength at home', 'Home', [2.8, 3.8, 6], 'strength'],
  ['yoga', 'Yoga', 'Home', [2.3, 3, 4], 'mobility'],
  ['surya', 'Suryanamaskar', 'Home', [2.8, 3.3, 5], 'mobility'],
  ['zumba', 'Zumba / dance', 'Home', [4.5, 6.5, 7.8], 'cardio'],
  ['stretch', 'Stretching & mobility', 'Home', [2, 2.3, 2.8], 'mobility'],
  ['gym_strength', 'Strength at gym', 'Gym', [3, 5, 6], 'strength'],
  ['treadmill', 'Treadmill', 'Gym', [3, 4.3, 8.3], 'cardio'],
  ['elliptical', 'Elliptical', 'Gym', [4, 5, 7], 'cardio'],
  ['rowing', 'Rowing machine', 'Gym', [3.5, 5, 8.5], 'cardio'],
  ['gym_bike', 'Exercise bike', 'Gym', [3.5, 6, 8.8], 'cardio'],
  ['walk', 'Outdoor walk', 'Outdoor', [2.8, 3.5, 5], 'cardio'],
  ['iwt', 'Interval walk', 'Outdoor', [3.5, 4.3, 5], 'cardio'],
  ['run', 'Run', 'Outdoor', [6, 8.3, 10.5], 'cardio'],
  ['cycle', 'Cycling', 'Outdoor', [4, 6.8, 10], 'cardio'],
  ['hike', 'Hike', 'Outdoor', [4.5, 6, 7.8], 'cardio'],
  ['swim', 'Swimming', 'Outdoor', [4.5, 5.8, 9.8], 'cardio'],
  ['sport', 'Sport / other', 'Outdoor', [3.5, 5.5, 8], 'cardio'],
];
export const ACTIVITIES: Activity[] = TABLE.map(([id, name, place, met, kind]) => ({ id, name, place, met, kind }));
export const ACT: Record<string, Activity> = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));
const LEVELS: Intensity[] = ['low', 'moderate', 'vigorous'];
/** Unknown types from older data count as "Sport / other". */
export const activity = (type: string): Activity => ACT[type] || ACT.sport;
export const workoutKcal = (type: string, intensity: Intensity, min: number, kg: number | null) =>
  Math.round((activity(type).met[Math.max(0, LEVELS.indexOf(intensity))] * (kg || 65) * (min || 0)) / 60);
// WHO counts one vigorous minute as two moderate ones; light effort does not count.
export const intensityMin = (w: Workout) =>
  (w.intensity === 'vigorous' ? 2 : w.intensity === 'moderate' ? 1 : 0) * (w.min || 0);
