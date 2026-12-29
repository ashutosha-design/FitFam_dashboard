import { type Goal, GOALS, pad } from '../../domain';
import { nf } from '../../lib/format';

const SINGULAR: Record<string, string> = { days: 'day', sessions: 'session', reps: 'rep' };

export function goalValue(g: Goal, v: number | null): string {
  if (v == null) return 'No data yet';
  const standard = GOALS[g.type]?.unit ?? '';
  const unit = g.unit || (v === 1 && SINGULAR[standard]) || standard;
  const number =
    g.type === 'run'
      ? `${Math.floor(v)}:${pad(Math.floor((v % 1) * 60 + 1e-6))}`
      : nf(v, ['weight', 'waist', 'custom'].includes(g.type) ? 1 : 0);
  return `${number} ${unit}`;
}

/** What the goal form can start from. */
export type GoalStart = Partial<Goal> & Pick<Goal, 'type'>;
export const PRESETS: (GoalStart & { title: string })[] = [
  { type: 'run', title: 'Run 10 km under 60 minutes', km: 10, target: 60 },
  { type: 'sessions', title: 'Complete 100 workout sessions', target: 100, start: 0 },
  { type: 'weight', title: 'Reach my target weight' },
  { type: 'reps', title: '20 push-ups in one go', exercise: 'Push-up', target: 20, start: 0 },
  { type: 'rhr', title: 'Lower my resting heart rate' },
  { type: 'weekly', title: 'Exercise four days every week', target: 4, start: 0 },
  { type: 'steps', title: 'Walk 8,000 steps a day', target: 8000 },
];
