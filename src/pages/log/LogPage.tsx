import { usePortal } from '../../app/portal';
import { useRemembered } from '../../app/memory';
import { go, type LogTab } from '../../app/router';
import { Icon } from '../../components/Icon';
import { addDays, type ISODate, today } from '../../domain';
import LogBody from './LogBody';
import LogFood from './LogFood';
import LogImport from './LogImport';
import LogSleep from './LogSleep';
import LogWorkout from './LogWorkout';

const TABS: [Exclude<LogTab, 'import'>, string][] = [
  ['workout', 'Workout'],
  ['food', 'Food'],
  ['body', 'Weight'],
  ['sleep', 'Sleep'],
];

export default function LogPage({ tab }: { tab: LogTab }) {
  const { readOnly } = usePortal();
  // Nothing picked means today, so a page left open overnight moves on by itself.
  const [picked, setPicked] = useRemembered<ISODate | null>('date', null);
  const now = today();
  const date = picked ?? now;
  const setDate = (d: ISODate) => {
    if (d && d <= now) setPicked(d === now ? null : d);
  };

  if (tab === 'import')
    return (
      <>
        <div className="head">
          <h1>Log</h1>
          <button type="button" className="end" onClick={() => go('log-workout')}>
            Back to log
          </button>
        </div>
        {!readOnly && <LogImport />}
      </>
    );
  return (
    <>
      <div className="head">
        <h1>Log</h1>
        <DateBar date={date} onChange={setDate} />
        {!readOnly && (
          <button type="button" className="end" onClick={() => go('log-import')}>
            Upload from watch
          </button>
        )}
      </div>
      <nav className="tabs" aria-label="What to log">
        {TABS.map(([k, label]) => (
          <a key={k} href={`#log-${k}`} className={k === tab ? 'on' : ''} aria-current={k === tab ? 'page' : undefined}>
            <Icon name={k} />
            {label}
          </a>
        ))}
      </nav>
      {/* The key starts each day with its own drafts. */}
      {tab === 'workout' && <LogWorkout key={date} date={date} />}
      {tab === 'food' && <LogFood key={date} date={date} />}
      {tab === 'body' && <LogBody key={date} date={date} setDate={setDate} />}
      {tab === 'sleep' && <LogSleep key={date} date={date} />}
    </>
  );
}

function DateBar({ date, onChange }: { date: ISODate; onChange: (d: ISODate) => void }) {
  return (
    <div className="date">
      <button type="button" aria-label="Previous day" onClick={() => onChange(addDays(date, -1))}>
        ‹
      </button>
      <input type="date" aria-label="Date" value={date} max={today()} onChange={(e) => onChange(e.target.value)} />
      <button type="button" aria-label="Next day" disabled={date >= today()} onClick={() => onChange(addDays(date, 1))}>
        ›
      </button>
    </div>
  );
}
