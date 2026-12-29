import { bmi, type BodyPart, type Days, num, type Num, series } from '../../domain';
import { nf } from '../../lib/format';

const TORSO =
  'M0 60C5 60 9 60 10 58L11 72C16 80 33 80 43 87C49 92 45 108 39 124C35 142 29 156 28 174C27 192 38 206 40 226C43 256 37 292 29 322C25 338 31 352 30 370C28 396 19 420 17 438C18 446 28 450 27 456L6 456C4 448 7 436 7 424C6 404 5 390 7 370C9 350 4 338 5 322C5 296 3 268 0 246Z';
const ARM =
  'M40 86C53 88 58 102 60 122C62 142 66 152 70 172C74 194 77 210 80 224C84 234 84 246 77 250C70 250 69 240 69 230C64 214 58 198 54 180C50 160 45 144 40 124Z';
interface Label {
  part: BodyPart;
  name: string;
  at: [number, number];
  /** Where its line touches the body. */
  to: [number, number];
  side: 'left' | 'right';
}
const LABELS: Label[] = [
  { part: 'arm', name: 'Arm', at: [104, 128], to: [142, 128], side: 'left' },
  { part: 'waist', name: 'Waist', at: [104, 218], to: [170, 178], side: 'left' },
  { part: 'thigh', name: 'Thigh', at: [104, 312], to: [164, 284], side: 'left' },
  { part: 'chest', name: 'Chest', at: [296, 92], to: [240, 122], side: 'right' },
  { part: 'hip', name: 'Hip', at: [296, 254], to: [241, 230], side: 'right' },
];
const TAPES: [cx: number, cy: number, rx: number][] = [
  [200, 122, 41],
  [200, 178, 29],
  [200, 230, 41],
  [181, 284, 18],
];

interface Reading {
  value: number;
  change: number;
}
const changeText = (r: Reading | null) =>
  !r || Math.abs(r.change) < 0.05 ? '' : `${r.change > 0 ? '▲' : '▼'} ${nf(Math.abs(r.change), 1)}`;

/** Front view of a body with a tape line and the latest number for each measurement. */
export function BodyFigure({ days, height }: { days: Days; height: Num }) {
  const read = (k: BodyPart | 'kg'): Reading | null => {
    const s = series(days, (d) => num(k === 'kg' ? d.kg : d.body?.[k]));
    return s.length ? { value: s[s.length - 1].y, change: s[s.length - 1].y - s[0].y } : null;
  };
  const cm = (r: Reading | null, none: string) => (r ? nf(r.value, 1) + ' cm' : none);
  const weight = read('kg');
  const b = weight && bmi(weight.value, height);
  const numbers: [string, string, Reading | null][] = [
    ['Weight', weight ? nf(weight.value, 1) + ' kg' : '–', weight],
    ['BMI', b ? nf(b, 1) : '–', null],
    ['Body fat', read('fat') ? nf(read('fat')!.value, 1) + ' %' : '–', read('fat')],
    ['Muscle mass', read('muscle') ? nf(read('muscle')!.value, 1) + ' kg' : '–', read('muscle')],
  ];
  const half = (
    <>
      <path d={TORSO} />
      <path d={ARM} />
    </>
  );
  return (
    <div className="card body">
      <svg
        viewBox="0 0 400 470"
        role="img"
        aria-label={LABELS.map((l) => `${l.name} ${cm(read(l.part), 'not measured')}`).join(', ')}
      >
        <g fill="light-dark(#c9ccd2,#555a62)">
          <ellipse cx="200" cy="38" rx="20" ry="26" />
          <g transform="translate(200 4)">{half}</g>
          <g transform="translate(200 4) scale(-1 1)">{half}</g>
        </g>
        <g fill="none" stroke="var(--hot)" strokeWidth="3">
          {TAPES.map(([cx, cy, rx]) => (
            <ellipse key={cy} cx={cx} cy={cy} rx={rx} ry="5" />
          ))}
          <ellipse cx="150" cy="128" rx="11" ry="4" transform="rotate(-10 150 128)" />
        </g>
        {LABELS.map(({ part, name, at: [x, y], to, side }) => {
          const r = read(part);
          const right = side === 'right';
          const text = { x: right ? x + 4 : x - 4, textAnchor: right ? 'start' : 'end' } as const;
          return (
            <g key={part}>
              <path d={`M${right ? x - 2 : x + 2} ${y}L${to[0]} ${to[1]}`} stroke="var(--mute)" fill="none" />
              <text {...text} y={y - 14}>
                {name}
              </text>
              <text {...text} y={y + 6} className="v">
                {cm(r, '–')}
              </text>
              <text {...text} y={y + 24}>
                {changeText(r)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="stk">
        <div className="nums">
          {numbers.map(([name, value, reading]) => (
            <div key={name}>
              <span>{name}</span>
              <b>{value}</b>
              <span>{changeText(reading)}</span>
            </div>
          ))}
        </div>
        <small>Arrows show the change since your first entry.</small>
      </div>
    </div>
  );
}
