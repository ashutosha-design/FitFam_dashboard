import { usePerson } from '../../app/portal';
import { useUi } from '../../app/ui';
import { type PlanRow, PlanRows } from '../../components/ui';
import { PlanDialog } from '../../dialogs/PlanDialog';
import { makePlan, type NutritionPlan, planReview, type Targets } from '../../domain';
import { dateText, LONG_DATE, nf, niceDate } from '../../lib/format';

const signedKg = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)} kg`;
const planName = (q: NutritionPlan) =>
  q.mode === 'keep' ? 'Hold my weight' : `${q.mode === 'lose' ? 'Lose' : 'Gain'} ${nf(q.pace, 2)} kg a week`;

export function PlanCard() {
  const { me, days, kg, targets, save, readOnly } = usePerson();
  const { openDialog } = useUi();
  const edit = () => openDialog(<PlanDialog />);
  if (targets.minor) return null;
  const q = me.plan;
  if (!q || !targets.kcal || !targets.protein)
    return (
      <div className="card act sb">
        <div>
          <h2>Nutrition plan</h2>
          <small>Set a weight, calorie and nutrition goal, and get scored on it each week.</small>
        </div>
        {!readOnly && (
          <button type="button" className="pri" onClick={edit}>
            Set my plan
          </button>
        )}
      </div>
    );

  const T = targets as Required<Targets> & { kcal: number };
  const r = planReview({ ...me, plan: q }, days, T);
  const averages: PlanRow[] = [
    ['Calories', r.ate.kcal, T.kcal, ''],
    ['Protein', r.ate.p, T.protein, ' g'],
    ['Carbs', r.ate.c, T.carbs, ' g'],
    ['Fat', r.ate.f, T.fat, ' g'],
    ['Fibre', r.ate.fi, T.fibre, ' g'],
  ];
  const by = q.mode !== 'keep' && me.targetWeight && me.targetDate;

  /** Moves the calorie target and lets carbs take up the difference. */
  function changeCalories(kcal: number) {
    const n = makePlan(me, kg!, { mode: q!.mode, pace: +q!.pace, target: me.targetWeight, kcal });
    const old = { kcalTarget: me.kcalTarget ?? null, plan: q };
    const plan = { ...q, c: Math.max(0, Math.round((kcal - q!.p * 4 - n.f * 9) / 4)), f: n.f, fi: n.fi };
    void save(`profiles/${me.id}`, { kcalTarget: kcal, plan }, `Target set to ${nf(kcal)} kcal`, () =>
      save(`profiles/${me.id}`, old),
    );
  }
  const grade = (score: number | null) => (score == null ? '' : score >= 85 ? 'g' : score >= 65 ? 'm' : 'b');

  return (
    <div className="card stk">
      <div className="act sb">
        <div>
          <h2>Nutrition plan</h2>
          <small>
            {planName(q)}
            {by && `, ${nf(me.targetWeight, 1)} kg by ${niceDate(me.targetDate!, LONG_DATE)}`}
          </small>
        </div>
        {!readOnly && (
          <button type="button" onClick={edit}>
            Edit plan
          </button>
        )}
      </div>
      <div className="rev">
        <div>
          <div className="sc">
            <b>
              {r.score ?? '–'}
              <small> / 100</small>
            </b>
            <span>
              <strong>{r.status}</strong>Last 7 days
            </span>
          </div>
          <div className="week">
            {r.list.map((x) => (
              <div key={x.k}>
                <span className={grade(x.score)}>{x.score ?? (x.fast ? 'Fast' : '–')}</span>
                <small>{dateText(x.k, { weekday: 'short' })}</small>
              </div>
            ))}
          </div>
          <p className="tipx">{r.tip}</p>
          {r.to && kg && !readOnly && (
            <button type="button" onClick={() => changeCalories(r.to!)}>
              Change target to {nf(r.to)} kcal
            </button>
          )}
        </div>
        <div>
          <h3>Daily average</h3>
          <PlanRows rows={averages} />
          <p className="act sb wr">
            <span>Weight per week</span>
            <span>
              <b>{r.rate == null ? 'Needs 3 weigh-ins over 10 days' : signedKg(r.rate)}</b>{' '}
              <small>plan {signedKg(r.want)}</small>
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
