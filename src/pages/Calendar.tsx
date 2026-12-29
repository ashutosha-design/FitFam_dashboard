import type { ReactNode } from 'react';
import { useRemember, useRemembered } from '../app/memory';
import { usePerson } from '../app/portal';
import { go } from '../app/router';
import { Icon } from '../components/Icon';
import { Segmented } from '../components/ui';
import { WorkoutItem } from '../components/WorkoutItem';
import {
  addDays,
  type Day,
  type Days,
  dayStats,
  did,
  isActive,
  iso,
  type ISODate,
  items,
  parse,
  PRACTICES,
  runs,
  sum,
  type Targets,
  today,
  weekStart,
} from '../domain';
import { dateText, hoursMinutes, nf, niceDate, plural, shortDate } from '../lib/format';

type View = 'week' | 'month';
const LEVELS = ['8,000+ steps only', 'Under 20 min', '20+ min', '45+ min'];

/** How a day is coloured: 1 steps only, 2 to 4 by workout length, 5 recovery. */
function levelOf(d: Day | undefined, T: Targets) {
  const s = dayStats(d, T);
  if (s.workouts.length) return s.min >= 45 ? 4 : s.min >= 20 ? 3 : 2;
  return s.rest ? 5 : isActive(d) ? 1 : 0;
}
const seven = (from: ISODate) => [...Array(7)].map((_, i) => addDays(from, i));

export default function Calendar() {
  const { days, targets: T } = usePerson();
  const t = today();
  const [view, setView] = useRemembered<View>('calendar-view', 'month');
  const [picked, setPicked] = useRemembered<{ at: ISODate; chosen: boolean } | null>('calendar-at', null);
  const at = picked?.at ?? t;
  const d = parse(at);
  const month = view === 'month';
  const inMonth = (k: ISODate) => !month || parse(k).getMonth() === d.getMonth();

  let shown = seven(weekStart(at));
  if (month) {
    const first = weekStart(iso(new Date(d.getFullYear(), d.getMonth(), 1)));
    shown = [...Array(42)].map((_, i) => addDays(first, i));
    if (!inMonth(shown[35])) shown.length = 35;
  }
  const title = month
    ? dateText(at, { month: 'long', year: 'numeric' })
    : `${shortDate(shown[0])} to ${shortDate(shown[6])}`;
  const move = (n: number) =>
    setPicked({
      at: month ? iso(new Date(d.getFullYear(), d.getMonth() + n, 1)) : addDays(at, n * 7),
      chosen: false,
    });

  const inside = shown.filter((k) => inMonth(k) && k <= t);
  const best = inside.length ? Math.max(0, ...runs(days, inside[0], inside[inside.length - 1]).map((r) => r.n)) : 0;
  return (
    <>
      <div className="head">
        <h1>Calendar</h1>
        <div className="end">
          <Segmented
            options={[
              ['week', 'Week'],
              ['month', 'Month'],
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      </div>
      <Cheer view={view} at={at} inside={inside} best={best} days={days} />
      <div className="cols">
        <div className="card stk">
          <div className="act sb">
            <button type="button" aria-label="Earlier" onClick={() => move(-1)}>
              ‹
            </button>
            <h2>{title}</h2>
            <button type="button" aria-label="Later" onClick={() => move(1)}>
              ›
            </button>
          </div>
          <div className="cal">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => (
              <div key={i} className="h">
                {x}
              </div>
            ))}
            {shown.map((k) => (
              <DayCell
                key={k}
                date={k}
                day={days[k]}
                level={levelOf(days[k], T)}
                outside={!inMonth(k)}
                selected={!!picked?.chosen && k === at}
                onClick={() => setPicked({ at: k, chosen: true })}
              />
            ))}
          </div>
          <div className="key">
            <span>
              <Icon name="tick" />
              Workout
            </span>
            {LEVELS.map((x, i) => (
              <span key={x}>
                <i className={`l${i + 1}`} style={{ background: 'var(--l)' }} />
                {x}
              </span>
            ))}
            <span>
              <i className="l5" style={{ background: 'var(--l)' }} />
              Recovery
            </span>
            <span>
              <i className="fd" />
              Fasting
            </span>
          </div>
        </div>
        <div className="stk" style={{ gap: 16 }}>
          <Totals dates={inside} best={best} />
          <DayCard date={at} />
        </div>
      </div>
    </>
  );
}

interface CellProps {
  date: ISODate;
  day: Day | undefined;
  level: number;
  outside: boolean;
  selected: boolean;
  onClick: () => void;
}
function DayCell({ date, day, level, outside, selected, onClick }: CellProps) {
  const t = today();
  const n = items(day?.workouts).length;
  const activity = n ? `${n} ${plural(n, 'workout')}` : level === 5 ? '' : level ? 'active' : 'no activity';
  const label = [niceDate(date), activity, day?.rest && 'recovery day', day?.fast && 'fasting day'];
  const classes = [`d l${level}`, outside && 'out', date === t && 'now', selected && 'sel', date > t && 'fut'];
  return (
    <button
      type="button"
      className={classes.filter(Boolean).join(' ')}
      aria-label={label.filter(Boolean).join(', ')}
      tabIndex={outside ? -1 : undefined}
      onClick={onClick}
    >
      {parse(date).getDate()}
      {n ? <Icon name="tick" /> : day?.rest && <Icon name="rest" />}
      {day?.fast && <u />}
    </button>
  );
}

function Totals({ dates, best }: { dates: ISODate[]; best: number }) {
  const { days, targets: T } = usePerson();
  const st = dates.map((k) => dayStats(days[k], T));
  const rest = st.filter((s) => s.rest).length;
  const fast = st.filter((s) => s.fast).length;
  const nums: [string, string | number][] = [
    ['Active days', dates.filter((k) => isActive(days[k])).length],
    ['Workout days', st.filter((s) => s.workouts.length).length],
    ['Active minutes', nf(sum(st.map((s) => s.min)))],
    ['Intensity min', nf(sum(st.map((s) => s.im)))],
    ['Distance, km', nf(sum(st.map((s) => s.km)), 1)],
    ['Best streak', best],
  ];
  if (rest) nums.push(['Recovery days', rest]);
  if (fast) nums.push(['Fasting days', fast]);
  return (
    <div className="card nums">
      {nums.map(([label, v]) => (
        <div key={label}>
          <b>{v}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

interface CheerProps {
  view: View;
  at: ISODate;
  /** The days on screen up to today. */
  inside: ISODate[];
  best: number;
  days: Days;
}
/** One line that names what was achieved in the period on screen. */
function Cheer({ view, at, inside, best, days }: CheerProps) {
  if (!inside.length) return null;
  const month = view === 'month';
  const count = (ks: ISODate[]) => ks.filter((k) => items(days[k]?.workouts).length).length;
  const current = inside[inside.length - 1] === today();
  const d = parse(at);
  let before = inside.map((k) => addDays(k, -7));
  if (month) {
    // The same number of days from the month before.
    const start = iso(new Date(d.getFullYear(), d.getMonth() - 1, 1));
    const length = new Date(d.getFullYear(), d.getMonth(), 0).getDate();
    before = [...Array(Math.min(inside.length, length))].map((_, i) => addDays(start, i));
  }
  const n = count(inside);
  const m = count(before);
  const name = month ? 'in ' + dateText(at, { month: 'long' }) : current ? 'this week' : 'that week';
  const done = `${n} workout ${plural(n, 'day')} ${name}`;

  let line: [string, string];
  if (!n)
    line = current
      ? ['A blank page, not a bad one.', 'One workout turns the first square green.']
      : ['A quiet stretch.', 'Rest happens. The next square is yours.'];
  else if (m && n > m) line = [`${done}, ${n - m} more than the ${view} before.`, 'Past you is taking notes.'];
  else if (best >= 7) line = [`${best} active days in a row.`, 'That is no longer luck. That is you.'];
  else
    line = [
      `${done}.`,
      n >= 3 ? 'Every green square was a choice. Good choices.' : 'Green looks good on you. Add another.',
    ];
  return (
    <p className="cheer">
      <b>{line[0]}</b> <span>{line[1]}</span>
    </p>
  );
}

function DayCard({ date }: { date: ISODate }) {
  const { days, targets } = usePerson();
  const remember = useRemember();
  const d = days[date];
  const s = dayStats(d, targets);
  const rows = [
    ['Day type', [s.rest && 'Recovery', s.fast && 'Fasting'].filter(Boolean).join(', ')],
    ['Food', s.food.n ? nf(s.food.kcal) + ' kcal' : ''],
    ['Sleep', s.sleep && hoursMinutes(s.sleep.h)],
    ['Steps', s.steps ? nf(s.steps) : ''],
    ['Weight', s.kg ? nf(s.kg, 1) + ' kg' : ''],
    [
      'Practice',
      PRACTICES.filter((q) => q.id !== 'iwt' && did(d, q.id))
        .map((q) => q.name)
        .join(', '),
    ],
  ].filter((r) => r[1]) as [string, ReactNode][];
  const notes = [
    ['Food', d?.notes?.food],
    ['Weight', d?.notes?.body],
    ['Sleep', d?.sleep?.notes],
  ].filter((r) => r[1]);
  const empty = !s.workouts.length && !rows.length && !notes.length;
  return (
    <div className="card">
      <div className="act sb">
        <h2>{niceDate(date)}</h2>
        {date <= today() && (
          <button
            type="button"
            onClick={() => {
              remember('date', date === today() ? null : date);
              go('log-workout');
            }}
          >
            Open log
          </button>
        )}
      </div>
      {empty ? (
        <p className="sm">{date > today() ? 'Still to come.' : 'Nothing logged.'}</p>
      ) : (
        <ul className="rows">
          {s.workouts.map((w) => (
            <WorkoutItem key={w.id} workout={w} />
          ))}
          {rows.map(([label, value]) => (
            <li key={label}>
              <span className="t">{label}</span>
              <b style={{ textAlign: 'right' }}>{value}</b>
            </li>
          ))}
          {notes.map(([label, note]) => (
            <li key={label + ' note'}>
              <div className="t">
                <small>{label} note</small>
                {note}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
