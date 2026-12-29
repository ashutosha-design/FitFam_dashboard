import { useRemembered } from '../../app/memory';
import { usePerson } from '../../app/portal';
import { useUi } from '../../app/ui';
import { Chart } from '../../components/Chart';
import { Field, LogForm, More, NoteBox, numeric, Submit } from '../../components/form';
import { ProfileDialog } from '../../dialogs/ProfileDialog';
import {
  addDays,
  bmi,
  bmiBand,
  type BodyPart,
  type ISODate,
  latest,
  num,
  series,
  sorted,
  today,
  weightPath,
} from '../../domain';
import { LONG_DATE, nf, niceDate, plural, text } from '../../lib/format';
import { BODY } from '../../lib/options';

type BodyDraft = Partial<Record<BodyPart | 'kg' | 'note', string>>;

export default function LogBody({ date, setDate }: { date: ISODate; setDate: (d: ISODate) => void }) {
  const { me, days, targets, saveDay, readOnly } = usePerson();
  const { toast } = useUi();
  const [draft, setDraft] = useRemembered<BodyDraft>('body-' + date, {});
  const day = days[date];
  const set = (patch: BodyDraft) => setDraft((d) => ({ ...d, ...patch }));
  const last = latest(days, (d) => num(d.kg), date);
  const kg = draft.kg ?? text(day?.kg);
  const b = bmi(num(kg) || last?.y, me.height);
  const measured = (k: ISODate) => Object.values(days[k].body ?? {}).filter(Boolean).length;
  const recent = sorted(days)
    .filter((k) => days[k].kg || measured(k))
    .slice(-6)
    .reverse();

  async function submit() {
    const body: Partial<Record<BodyPart, number | null>> = {};
    for (const [k] of BODY) if (draft[k] !== undefined) body[k] = num(draft[k]);
    const note = draft.note?.trim();
    const change = {
      ...(draft.kg !== undefined && { kg: num(draft.kg) }),
      ...(Object.keys(body).length && { body }),
      ...(note !== undefined && { notes: { body: note } }),
    };
    const filled = note || [...Object.values(body), change.kg].some((v) => v != null);
    if (!Object.keys(change).length || (!day && !filled)) return toast('Enter a weight or a note first.');
    if (await saveDay(date, change, 'Saved')) setDraft({});
  }

  return (
    <div className="cols">
      <div className="stk" style={{ gap: 16 }}>
        <LogForm className="card form" onSubmit={submit}>
          <div className="all huge">
            <Field
              label="Weight (kg)"
              hint={last && `Last ${nf(last.y, 1)} kg, ${niceDate(last.x)}`}
              value={kg}
              {...numeric(10, 400)}
              onChange={(e) => set({ kg: e.target.value })}
            />
          </div>
          <NoteBox
            value={draft.note ?? text(day?.notes?.body)}
            placeholder="Before breakfast, after travel…"
            onChange={(note) => set({ note })}
          />
          <More id="body" label="Body measurements (weekly or monthly)">
            <div className="form">
              {BODY.map(([k, label, unit]) => {
                const before = latest(days, (d) => num(d.body?.[k]), addDays(date, -1));
                return (
                  <Field
                    key={k}
                    label={`${label} (${unit})`}
                    hint={before && `Last ${nf(before.y, 1)}`}
                    value={draft[k] ?? text(day?.body?.[k])}
                    {...numeric(1, 300)}
                    onChange={(e) => set({ [k]: e.target.value })}
                  />
                );
              })}
            </div>
          </More>
          <div className="all act">
            <Submit className="pri big">Save</Submit>
          </div>
        </LogForm>
        <PathCard />
      </div>
      <div className="card stk">
        {b && (
          <>
            <div className="nums">
              <div>
                <span>BMI</span>
                <b>{b.toFixed(1)}</b>
              </div>
            </div>
            <small>
              {targets.minor
                ? 'For children, read BMI against an age chart.'
                : `${bmiBand(b)}, by Asian Indian cut-offs`}
            </small>
          </>
        )}
        <h2>Recent</h2>
        {recent.length ? (
          <ul className="rows">
            {recent.map((k) => (
              <li key={k}>
                <div className="t">
                  <b>{days[k].kg ? nf(days[k].kg, 1) + ' kg' : 'Measurements'}</b>
                  <small>
                    {niceDate(k)}
                    {measured(k) ? `, ${measured(k)} ${plural(measured(k), 'measurement')}` : ''}
                  </small>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setDate(k);
                      scrollTo(0, 0);
                    }}
                  >
                    Edit
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="sm">No weigh-ins yet.</p>
        )}
      </div>
    </div>
  );
}

/** Weigh-ins against the straight line that reaches the target on the target date. */
function PathCard() {
  const { me, days, goals, targets, readOnly } = usePerson();
  const { openDialog } = useUi();
  const t = today();
  const path = targets.minor ? null : weightPath(me, goals, days);
  const pts = series(days, (d) => num(d.kg), path ? path.from : addDays(t, -90), t);
  const fmt = (v: number) => nf(v, 1) + ' kg';
  if (!pts.length)
    return (
      <div className="card stk">
        <h2>Weight progress</h2>
        <p className="sm">Your graph starts with your first weigh-in.</p>
      </div>
    );

  const now = pts[pts.length - 1];
  const verdict = () => {
    if (!path) return '';
    if (t > path.to) return `Your target date was ${niceDate(path.to)}. Set a new one to redraw the path.`;
    const want = path.at(now.x);
    const ahead = path.b < path.a ? want - now.y : now.y - want;
    if (Math.abs(ahead) < 0.15) return 'Right on the path.';
    return `${nf(Math.abs(ahead), 1)} kg ${ahead > 0 ? 'ahead of' : 'behind'} the path.`;
  };
  const tooFast = path && t <= path.to && path.b < path.a && -path.perWeek > Math.min(1, path.a * 0.01);
  return (
    <div className="card stk">
      <div>
        <h2>Weight progress</h2>
        {path && <p className="say">{verdict()}</p>}
      </div>
      {path && (
        <div className="key">
          <span>
            <i style={{ background: 'var(--hot)' }} />
            You, {fmt(now.y)}
          </span>
          <span>
            <svg viewBox="0 0 22 6" style={{ width: 22, height: 6 }} aria-hidden="true">
              <path d="M0 3h22" stroke="var(--ink)" strokeWidth="2" strokeDasharray="6 4" />
            </svg>
            Where to be, {fmt(path.at(now.x))}
          </span>
        </div>
      )}
      <Chart
        className="plot tall"
        config={{
          kind: 'line',
          title: 'Weight progress' + (path ? ' against the path to your goal' : ''),
          pts,
          fmt,
          path: path
            ? [
                { x: path.from, y: path.a },
                { x: path.to, y: path.b },
              ]
            : undefined,
          pathAt: path?.at,
        }}
      />
      {path && (
        <small>
          {fmt(path.b)} by {niceDate(path.to, LONG_DATE)}, about {nf(Math.abs(path.perWeek), 2)} kg a week
        </small>
      )}
      {tooFast && (
        <p className="sm">That pace is fast. 0.25 to 0.75 kg a week is easier to keep, so consider a later date.</p>
      )}
      {!path && !targets.minor && !readOnly && (
        <div className="act">
          <button type="button" onClick={() => openDialog(<ProfileDialog profile={me} />)}>
            Set a target weight and date
          </button>
        </div>
      )}
    </div>
  );
}
