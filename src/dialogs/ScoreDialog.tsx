import { usePerson } from '../app/portal';
import { go, type Route } from '../app/router';
import { useUi } from '../app/ui';
import { CloseButton } from '../components/form';
import { health, RANKS } from '../domain';

export function ScoreDialog() {
  const { me, days, goals, targets } = usePerson();
  const { closeDialog } = useUi();
  const h = health(me, days, goals, targets);
  return (
    <>
      <h2 id="dlgt">
        Health score {h.score}, {h.rank}
      </h2>
      <ul className="rows">
        {h.parts.map((q) => (
          <li key={q.name}>
            <div className="t">
              <div className="act sb">
                <b>{q.name}</b>
                <b>
                  {Math.round(q.pts)} <span className="sm">/ {q.max}</span>
                </b>
              </div>
              <div className="track" style={{ margin: '7px 0' }}>
                <i style={{ width: `${q.v * 100}%` }} />
              </div>
              <small>{q.text}</small>
            </div>
            <button
              type="button"
              aria-label={`Open ${q.name}`}
              onClick={() => {
                closeDialog();
                go(q.go as Route);
              }}
            >
              Open
            </button>
          </li>
        ))}
      </ul>
      <p className="sm" style={{ margin: '12px 0' }}>
        Points come from your last 7 days. Ranks: {RANKS.map(([from, name]) => `${name} ${from}+`).join(', ')}. This is
        a motivation score, not a medical measure.
      </p>
      <div className="act">
        <CloseButton />
      </div>
    </>
  );
}
