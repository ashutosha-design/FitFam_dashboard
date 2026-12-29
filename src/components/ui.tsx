import type { ReactNode } from 'react';
import { type Nutrition } from '../domain';
import { nf } from '../lib/format';

export const Avatar = ({ name }: { name: string }) => <span className="av">{(name || '?').trim()[0] || '?'}</span>;

export const Bar = ({ value, done }: { value: number; done?: boolean }) => (
  <div className={`bar ${done ? 'ok' : ''}`}>
    <i style={{ width: `${Math.max(0, Math.min(100, Math.round(value * 100) || 0))}%` }} />
  </div>
);

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: [T, string][];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          className={v === value ? 'on' : ''}
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export const DeleteButton = ({ name, onClick }: { name: string; onClick: () => void }) => (
  <button type="button" className="x" aria-label={`Delete ${name}`} onClick={onClick}>
    ×
  </button>
);

export const NutritionRow = ({ value }: { value: Omit<Nutrition, 'n'> }) => (
  <div className="nut">
    {(
      [
        ['kcal', value.kcal, ''],
        ['protein', value.p, ' g'],
        ['carbs', value.c, ' g'],
        ['fat', value.f, ' g'],
        ['fibre', value.fi, ' g'],
      ] as const
    ).map(([name, v, unit]) => (
      <span key={name}>
        <b>
          {nf(v, unit ? 1 : 0)}
          {unit}
        </b>
        {name}
      </span>
    ))}
  </div>
);

export type PlanRow = [name: string, eaten: number | null, target: number, unit: string];
/** Protein and fibre are floors, so going over them is fine. The others turn orange past 110%. */
export const PlanRows = ({ rows }: { rows: PlanRow[] }) => (
  <div className="pr">
    {rows.map(([name, eaten, target, unit]) => {
      const over = (eaten ?? 0) > target * 1.1 && !['Protein', 'Fibre'].includes(name) ? 'over' : '';
      return (
        <div key={name}>
          <span>{name}</span>
          <b className={over}>
            {nf(eaten)}
            <small>
              {' '}
              / {nf(target)}
              {unit}
            </small>
          </b>
          <div className="track">
            <i className={over} style={{ width: `${Math.min(100, ((eaten || 0) / target) * 100)}%` }} />
          </div>
        </div>
      );
    })}
  </div>
);

export const Row = ({ label, value }: { label: string; value?: ReactNode }) => (
  <li>
    <span className="t">{label}</span>
    <b style={{ maxWidth: '60%', textAlign: 'right' }}>{value || 'Not set'}</b>
  </li>
);
