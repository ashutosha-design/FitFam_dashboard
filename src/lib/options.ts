import type { BodyPart, FoodQuality, MealName } from '../domain';

export const MEALS: MealName[] = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];
export const QUALITY: [FoodQuality, string][] = [
  ['h', 'Home-cooked'],
  ['o', 'Outside'],
  ['p', 'Processed'],
];
export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Legs', 'Glutes', 'Full body'];
export const EQUIPMENT = ['Bodyweight only', 'Dumbbells', 'Kettlebell', 'Resistance band', 'Barbell', 'Machines'];
export const EXERCISES = [
  'Push-up',
  'Squat',
  'Lunge',
  'Plank (seconds)',
  'Pull-up',
  'Bench press',
  'Deadlift',
  'Shoulder press',
  'Row',
  'Lat pulldown',
  'Biceps curl',
  'Triceps extension',
  'Leg press',
  'Hip thrust',
  'Kettlebell swing',
  'Crunch',
];
export const BODY: [BodyPart, string, string][] = [
  ['fat', 'Body fat', '%'],
  ['muscle', 'Muscle mass', 'kg'],
  ['waist', 'Waist', 'cm'],
  ['chest', 'Chest', 'cm'],
  ['hip', 'Hip', 'cm'],
  ['arm', 'Arm', 'cm'],
  ['thigh', 'Thigh', 'cm'],
];
export const AIMS = [
  'Strength (upper, lower, core)',
  'Weight reduction',
  'Body toning',
  'Flexibility & mobility',
  'Immunity',
  'Longevity',
];
