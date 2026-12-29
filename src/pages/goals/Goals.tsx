import { usePerson } from '../../app/portal';
import { useUi } from '../../app/ui';
import { Bar } from '../../components/ui';
import { GoalDialog } from '../../dialogs/GoalDialog';
import { addDays, awards, goalState, type GoalState, today } from '../../domain';
import { daysN, LONG_DATE, niceDate, plural } from '../../lib/format';
import type { GoalDoc } from '../../store/types';
import { Awards } from './Awards';
import { goalValue, PRESETS } from './goalText';
import { PlanCard } from './PlanCard';

export default function Goals() {
  const { days, goals, readOnly } = usePerson();
  const { openDialog } = useUi();
  const later = () => addDays(today(), 90);
  const list = goals
    .map((goal) => ({ goal, state: goalState(goal, days) }))
    .sort(
      (a, b) =>
        +(a.state.status === 'Achieved') - +(b.state.status === 'Achieved') ||
        (a.goal.date || '9').localeCompare(b.goal.date || '9'),
    );
  return (
    <>
      <div className="head">
        <h1>Goals</h1>
        {!readOnly && (
          <button
            type="button"
            className="pri end"
            onClick={() => openDialog(<GoalDialog start={{ type: 'weight', date: later() }} />)}
          >
            New goal
          </button>
        )}
      </div>
      <PlanCard />
      <NextAward />
      {list.length ? (
        <div className="goals">
          {list.map(({ goal, state }) => (
            <GoalCard key={goal.id} goal={goal} state={state} />
          ))}
        </div>
      ) : (
        !readOnly && (
          <>
            <p>Progress fills in by itself from what you log. Start from one of these:</p>
            <div className="chips" style={{ marginTop: 14 }}>
              {PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => openDialog(<GoalDialog start={{ ...p, date: later() }} />)}
                >
                  {p.title}
                </button>
              ))}
            </div>
          </>
        )
      )}
      <Awards />
    </>
  );
}

function GoalCard({ goal: g, state: s }: { goal: GoalDoc; state: GoalState }) {
  const { remove, save, readOnly } = usePerson();
  const { toast, openDialog } = useUi();
  const achieved = s.status === 'Achieved';
  const facts = [
    ['Progress', `${s.pct}%`],
    ['Current', goalValue(g, s.cur)],
    ['Start', goalValue(g, s.start)],
    ['Target', goalValue(g, s.target)],
    ['Target date', g.date ? niceDate(g.date, LONG_DATE) : 'None'],
    g.achievedOn && achieved
      ? ['Reached', niceDate(g.achievedOn)]
      : ['Time left', s.left == null ? '–' : s.left < 0 ? `${-s.left} ${plural(-s.left, 'day')} over` : daysN(s.left)],
  ];
  return (
    <article className="goal">
      <div className="act sb">
        <h3>{g.title}</h3>
        <span className={`tag ${achieved ? 'a' : s.status === 'In progress' ? 'i' : ''}`}>{s.status}</span>
      </div>
      <Bar value={s.pct / 100} done={achieved} />
      <dl>
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {!readOnly && (
        <div className="act">
          <button type="button" onClick={() => openDialog(<GoalDialog goal={g} start={g} />)}>
            Edit
          </button>
          <button
            type="button"
            className="txt"
            onClick={async () => {
              const { id, ...rest } = g;
              if (await remove(`goals/${id}`)) toast('Goal deleted', () => save(`goals/${id}`, rest));
            }}
          >
            Delete
          </button>
        </div>
      )}
    </article>
  );
}

function NextAward() {
  const { me, days, kg } = usePerson();
  const next = awards(days, me, kg)
    .filter((a) => a.next != null && a.have > 0)
    .sort((a, b) => a.away! - b.away!)[0];
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  return (
    <button
      type="button"
      className="near"
      onClick={() => document.getElementById('awards')?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })}
    >
      <span>{next ? 'Closest award' : 'Awards'}</span>
      <b>{next ? `${next.name}, ${daysN(next.away!)} away` : 'Start with one practice today'}</b>
    </button>
  );
}
