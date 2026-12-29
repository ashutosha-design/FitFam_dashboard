import { useState } from 'react';
import { usePerson } from '../app/portal';
import { useUi } from '../app/ui';
import { CloseButton, DialogFoot, Field, Form, numeric, Select } from '../components/form';
import { age, bmi, makePlan, num, type PlanMode, today } from '../domain';
import { LONG_DATE, nf, niceDate, text } from '../lib/format';
import { ProfileDialog } from './ProfileDialog';

const PACES: [number, string][] = [
  [0.25, 'Gentle, 0.25 kg a week'],
  [0.5, 'Steady, 0.5 kg a week'],
  [0.75, 'Fast, 0.75 kg a week'],
];
const GOAL_NAME: Record<PlanMode, string> = {
  lose: 'Weight loss',
  keep: 'General fitness',
  gain: 'Muscle gain',
};

export function PlanDialog() {
  const { me, kg, targets } = usePerson();
  const { openDialog } = useUi();
  if (kg && targets.tdee) return <PlanForm kg={kg} />;
  const missing = [!me.height && 'height', age(me.dob) == null && 'date of birth', !kg && 'weight'].filter(Boolean);
  return (
    <>
      <h2 id="dlgt">A few details first</h2>
      <p style={{ margin: '10px 0 16px' }}>The plan needs your {missing.join(', ')}.</p>
      <div className="act">
        <button type="button" className="pri" onClick={() => openDialog(<ProfileDialog profile={me} />)}>
          Edit profile
        </button>
        <CloseButton />
      </div>
    </>
  );
}

interface Draft {
  mode: PlanMode;
  target: string;
  pace: number;
  kcal: string;
  p: string;
  c: string;
  f: string;
  fi: string;
}

function PlanForm({ kg }: { kg: number }) {
  const { me, targets, save } = usePerson();
  const { toast, closeDialog } = useUi();
  const old = me.plan;
  const thin = (bmi(kg, me.height) ?? 99) < 18.5;

  /** Works the numbers out again: all of them, or only the nutrients for calories that were typed in. */
  const refill = (d: Draft, kcal?: string): Draft => {
    const r = makePlan(me, kg, { mode: d.mode, pace: d.pace, target: num(d.target), kcal: num(kcal) });
    return {
      ...d,
      kcal: kcal ?? String(r.kcal),
      p: String(r.p),
      c: String(r.c),
      f: String(r.f),
      fi: String(r.fi),
    };
  };
  const [d, setDraft] = useState<Draft>(() => {
    const usual = me.primaryGoal === 'Weight loss' ? 'lose' : me.primaryGoal === 'Muscle gain' ? 'gain' : 'keep';
    const nearest = PACES.map((x) => x[0]).reduce((a, b) =>
      Math.abs(b - (old?.pace || 0.5)) < Math.abs(a - (old?.pace || 0.5)) ? b : a,
    );
    const first: Draft = {
      mode: old?.mode ?? (thin ? 'gain' : usual),
      target: text(me.targetWeight),
      pace: nearest,
      kcal: text(targets.kcal),
      p: text(old?.p),
      c: text(old?.c),
      f: text(old?.f),
      fi: text(old?.fi),
    };
    return old ? first : refill(first);
  });
  const nutrient = (k: 'p' | 'c' | 'f' | 'fi') => ({
    value: d[k],
    required: true,
    onChange: (e: { target: { value: string } }) => setDraft({ ...d, [k]: e.target.value }),
  });

  const keep = d.mode === 'keep';
  const r = makePlan(me, kg, { mode: d.mode, pace: d.pace, target: num(d.target), kcal: num(d.kcal) });
  // Whether the pace had to be eased only shows before calories are fixed.
  const eased = makePlan(me, kg, { mode: d.mode, pace: d.pace, target: num(d.target) });
  const total = 4 * +d.p + 4 * +d.c + 9 * +d.f;
  const say = [
    r.bad || `You use about ${nf(r.tdee)} kcal a day.`,
    !r.bad &&
      !keep &&
      `At this plan: ${nf(r.pace, 2)} kg a week, ${nf(+d.target, 1)} kg by ${niceDate(r.date, LONG_DATE)}.`,
    !r.bad && eased.floor && +d.kcal === eased.kcal && 'The pace was eased to keep calories at a safe level.',
    Math.abs(total - +d.kcal) > +d.kcal * 0.08 && `Protein, carbs and fat add up to ${nf(total)} kcal.`,
  ];

  async function submit() {
    if (r.bad) return toast(r.bad);
    // The same goal keeps its starting point, so its progress is not lost.
    const same = old && old.mode === d.mode && +(me.targetWeight ?? 0) === +d.target;
    const change = {
      kcalTarget: +d.kcal,
      primaryGoal: GOAL_NAME[d.mode],
      plan: {
        mode: d.mode,
        pace: keep ? 0 : Math.round(r.pace * 100) / 100,
        start: same ? old.start : today(),
        kg: same ? old.kg : kg,
        p: +d.p,
        c: +d.c,
        f: +d.f,
        fi: +d.fi,
      },
      ...(!keep && { targetWeight: +d.target, targetDate: r.date }),
    };
    if (await save(`profiles/${me.id}`, change, 'Plan saved. Your food is now scored against it.')) closeDialog();
  }
  async function removePlan() {
    const before = { kcalTarget: me.kcalTarget ?? null, plan: old };
    closeDialog();
    await save(`profiles/${me.id}`, { plan: null, kcalTarget: null }, 'Plan removed', () =>
      save(`profiles/${me.id}`, before),
    );
  }

  const modes: [PlanMode, string][] = [
    ['keep', 'Hold my weight'],
    ['gain', 'Gain weight or muscle'],
  ];
  if (!thin) modes.unshift(['lose', 'Lose weight']);
  return (
    <Form onSubmit={submit}>
      <h2 id="dlgt">Nutrition plan</h2>
      <div className="form">
        <div className="all">
          <Select
            label="Goal"
            options={modes}
            value={d.mode}
            onChange={(e) => setDraft(refill({ ...d, mode: e.target.value as PlanMode }))}
          />
        </div>
        {!keep && (
          <>
            <Field
              label={`Target weight (kg), now ${nf(kg, 1)}`}
              required
              value={d.target}
              {...numeric(30, 300)}
              onChange={(e) => setDraft(refill({ ...d, target: e.target.value }))}
            />
            <Select
              label="Pace"
              options={PACES}
              value={d.pace}
              onChange={(e) => setDraft(refill({ ...d, pace: +e.target.value }))}
            />
          </>
        )}
        <p className="all tipx" role="status">
          {say.filter(Boolean).join(' ')}
        </p>
        <Field
          label="Calories a day"
          required
          value={d.kcal}
          {...numeric(800, 8000, 1)}
          onChange={(e) => setDraft(refill(d, e.target.value))}
        />
        <Field label="Protein (g)" {...numeric(1, 500, 1)} {...nutrient('p')} />
        <Field label="Carbs (g)" {...numeric(1, 1200, 1)} {...nutrient('c')} />
        <Field label="Fat (g)" {...numeric(1, 400, 1)} {...nutrient('f')} />
        <Field label="Fibre (g)" {...numeric(1, 120, 1)} {...nutrient('fi')} />
      </div>
      <p className="sm" style={{ marginTop: 12 }}>
        These are estimates. If you are pregnant or have a condition such as diabetes or kidney disease, agree the
        numbers with your doctor.
      </p>
      <DialogFoot save="Save plan">
        {old && (
          <button type="button" className="txt" onClick={removePlan}>
            Remove plan
          </button>
        )}
      </DialogFoot>
    </Form>
  );
}
