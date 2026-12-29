import { ACT, type Intensity, items, type WithId, type Workout } from '../../domain';
import { text } from '../../lib/format';

export interface SetDraft {
  ex: string;
  reps: string;
  kg: string;
}
/** What is typed in the workout form. Numbers stay as text until they are saved. */
export interface WorkoutDraft {
  /** Set while changing a saved workout. */
  id: string | null;
  type: string;
  min: string;
  intensity: Intensity;
  km: string;
  kcal: string;
  start: string;
  hr: string;
  link: string;
  equip: string;
  rounds: string;
  notes: string;
  src: string;
  muscles: Record<string, boolean>;
  sets: SetDraft[];
}
export const BLANK_SET: SetDraft = { ex: '', reps: '', kg: '' };

export const blankWorkout = (w: Partial<WorkoutDraft> = {}): WorkoutDraft => ({
  id: null,
  type: 'walk',
  min: '',
  intensity: 'moderate',
  km: '',
  kcal: '',
  start: '',
  hr: '',
  link: '',
  equip: '',
  rounds: '',
  notes: '',
  src: '',
  muscles: {},
  sets: [],
  ...w,
});

export const draftOf = (w: WithId<Workout>): WorkoutDraft => ({
  id: w.id,
  type: ACT[w.type] ? w.type : 'sport',
  min: text(w.min),
  intensity: w.intensity ?? 'moderate',
  km: text(w.km),
  kcal: text(w.kcal),
  start: text(w.start),
  hr: text(w.hr),
  link: text(w.link),
  equip: text(w.equip),
  rounds: text(w.rounds),
  notes: text(w.notes),
  src: text(w.src),
  muscles: { ...w.muscles },
  sets: items(w.sets).map((s) => ({ ex: text(s.ex), reps: text(s.reps), kg: text(s.kg) })),
});
