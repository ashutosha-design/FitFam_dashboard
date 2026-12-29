import type { ReactNode } from 'react';
import { activity, items, type Workout } from '../domain';
import { nf } from '../lib/format';

/** Only real YouTube addresses become links. */
function youtube(link: string | undefined) {
  try {
    const u = new URL(link ?? '');
    return u.protocol === 'https:' && /(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

export function WorkoutItem({ workout: w, children }: { workout: Workout; children?: ReactNode }) {
  const numbers = [
    w.min && `${nf(w.min)} min`,
    w.km && `${nf(w.km, 2)} km`,
    w.rounds && `${w.rounds} rounds`,
    w.kcal && `${nf(w.kcal)} kcal`,
  ].filter(Boolean);
  const sets = items(w.sets).map((s) => `${s.ex} ${s.reps || 0}${+s.kg ? ` × ${s.kg} kg` : ''}`);
  const video = youtube(w.link);
  return (
    <li>
      <div className="t">
        <b>{activity(w.type).name}</b>
        <small>{numbers.join(', ')}</small>
        {sets.length > 0 && <small>{sets.join(', ')}</small>}
        {w.notes && <small>{w.notes}</small>}
        {video && (
          <small>
            <a href={video} target="_blank" rel="noopener">
              Open video
            </a>
          </small>
        )}
      </div>
      {children}
    </li>
  );
}
