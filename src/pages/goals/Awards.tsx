import type { ReactNode } from 'react';
import { useRemember } from '../../app/memory';
import { usePerson } from '../../app/portal';
import { go } from '../../app/router';
import { useUi } from '../../app/ui';
import { Icon } from '../../components/Icon';
import { SessionDialog } from '../../dialogs/SessionDialog';
import { awards, canEatLess, did, goalState, type Practice, PRACTICES, today } from '../../domain';
import { daysN, niceDate, plural } from '../../lib/format';
import { blankWorkout } from '../log/workoutDraft';

const GROUPS = ['Mindfulness', 'Japanese practices', 'Fitness'] as const;

export function Awards() {
  const { me, days, kg } = usePerson();
  const list = awards(days, me, kg);
  const adult = canEatLess(me, kg);
  return (
    <>
      <h2 className="sec" id="awards">
        Awards
      </h2>
      <div className="card">
        <h3>Today's practice</h3>
        <ul className="rows">
          {PRACTICES.filter((q) => adult || !q.adult).map((q) => (
            <PracticeRow key={q.id} practice={q} />
          ))}
        </ul>
      </div>
      {GROUPS.map((group) => (
        <div key={group} className="stk">
          <h3>{group}</h3>
          <ul className="awards">
            {list
              .filter((a) => a.group === group)
              .map((a) => (
                <AwardCard
                  key={a.id}
                  name={a.name}
                  how={a.how}
                  progress={a.next == null ? 1 : a.have / a.next}
                  away={a.away == null ? 'All levels earned' : `${daysN(a.away)} away`}
                  note={
                    a.next == null ? `Last earned ${niceDate(a.got[a.got.length - 1].date)}` : `${a.have} of ${a.next}`
                  }
                  won={a.got.length ? `Level ${a.got.length} earned` : ''}
                >
                  <text className="kj" lang="ja" x="36" y="46" textAnchor="middle">
                    {a.k}
                  </text>
                </AwardCard>
              ))}
            {group === 'Fitness' && <DarumaCard />}
          </ul>
        </div>
      ))}
      <p className="sm">Days away assumes you keep going from today, at the pace shown on each award.</p>
    </>
  );
}

function PracticeRow({ practice: q }: { practice: Practice }) {
  const { days, saveDay, readOnly } = usePerson();
  const { openDialog } = useUi();
  const remember = useRemember();
  const done = did(days[today()], q.id);
  // An interval walk is an ordinary workout, so it is ticked by logging one.
  const walk = q.id === 'iwt';
  const logWalk = () => {
    remember('date', null);
    remember('workout', blankWorkout({ type: 'iwt', min: '30' }));
    go('log-workout');
  };
  const toggle = () => saveDay(today(), { practice: { [q.id]: !done } }, done ? 'Unticked' : 'Done for today');
  return (
    <li>
      <div className="t">
        <b>{q.name}</b>
        <small>{q.how}</small>
      </div>
      {q.phases && !done && !readOnly && (
        <button type="button" aria-label={`Start ${q.name}`} onClick={() => openDialog(<SessionDialog practice={q} />)}>
          Start
        </button>
      )}
      {(walk || readOnly) && done && (
        <span className="tick on" role="img" aria-label="Done">
          <Icon name="tick" />
        </span>
      )}
      {!readOnly && !(walk && done) && (
        <button
          type="button"
          className={`tick ${done ? 'on' : ''}`}
          aria-pressed={walk ? undefined : done}
          aria-label={walk ? 'Log an interval walk' : `${q.name} done today`}
          onClick={walk ? logWalk : toggle}
        >
          <Icon name="tick" />
        </button>
      )}
    </li>
  );
}

interface AwardCardProps {
  name: string;
  how: string;
  /** 0 to 1, drawn as a ring. */
  progress: number;
  away: string;
  note: string;
  won: string;
  /** The picture inside the ring. */
  children: ReactNode;
}
function AwardCard({ name, how, progress, away, note, won, children }: AwardCardProps) {
  const around = 2 * Math.PI * 32;
  return (
    <li className="award">
      <svg className={`medal ${won ? 'won' : ''}`} viewBox="0 0 72 72" aria-hidden="true">
        <circle className="m" cx="36" cy="36" r="26" />
        <circle cx="36" cy="36" r="32" fill="none" stroke="var(--track)" strokeWidth="5" />
        {progress > 0 && (
          <circle
            cx="36"
            cy="36"
            r="32"
            fill="none"
            stroke={progress >= 1 ? 'var(--grow)' : 'var(--hot)'}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${(around * Math.min(1, progress)).toFixed(1)} ${around.toFixed(1)}`}
            transform="rotate(-90 36 36)"
          />
        )}
        {children}
      </svg>
      <div>
        <h4>{name}</h4>
        <p className="away">{away}</p>
        <small>{how}</small>
        <small>{note}</small>
        {won && <span className="tag a">{won}</span>}
      </div>
    </li>
  );
}

/** One eye is painted when a goal has a date, the other when it is reached. */
function DarumaCard() {
  const { days, goals } = usePerson();
  const all = goals.map((goal) => ({ goal, state: goalState(goal, days) }));
  const won = all.filter((x) => x.state.status === 'Achieved').length;
  const next = all
    .filter((x) => x.state.status !== 'Achieved' && x.state.left != null && x.state.left >= 0)
    .sort((a, b) => a.state.left! - b.state.left!)[0];
  const eye = <circle cy="-2" r="2.4" fill="#111214" />;
  return (
    <AwardCard
      name="Daruma"
      progress={next ? next.state.pct / 100 : won ? 1 : 0}
      how={
        next
          ? `One eye painted for “${next.goal.title}”. Reach it to paint the other.`
          : 'Set a goal with a date to paint the first eye.'
      }
      away={next ? `${daysN(next.state.left!)} to your date` : won ? 'Both eyes painted' : 'Waiting for a goal'}
      note={next ? `${next.state.pct}% there` : ''}
      won={won ? `${won} ${plural(won, 'goal')} reached` : ''}
    >
      <g transform="translate(36 36)">
        <path d="M0-21C15-21 22-10 22 3C22 16 12 21 0 21S-22 16-22 3C-22-10-15-21 0-21z" fill="#d6321f" />
        <ellipse cy="-1" rx="15" ry="11" fill="#fff3e2" />
        <circle cx="-6" cy="-2" r="4" fill="#fff" stroke="#111214" strokeWidth="1.5" />
        <circle cx="6" cy="-2" r="4" fill="#fff" stroke="#111214" strokeWidth="1.5" />
        {(next || won > 0) && <g transform="translate(-6 0)">{eye}</g>}
        {!next && won > 0 && <g transform="translate(6 0)">{eye}</g>}
        <path d="M-5 6q5 3 10 0" fill="none" stroke="#111214" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    </AwardCard>
  );
}
