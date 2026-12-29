import { useState } from 'react';
import { usePerson } from '../app/portal';
import { useUi } from '../app/ui';
import { DialogFoot, Field, Form, numeric, Select } from '../components/form';
import { GOALS, goalState, type GoalType, num, today } from '../domain';
import { newId, text } from '../lib/format';
import type { GoalStart } from '../pages/goals/goalText';
import type { GoalDoc } from '../store/types';

/** Edits `goal`, or makes a new one filled in from `start`. */
export function GoalDialog({ goal, start }: { goal?: GoalDoc; start: GoalStart }) {
  const { me, days, save } = usePerson();
  const { closeDialog } = useUi();
  const [type, setType] = useState<GoalType>(start.type);
  // Another kind of goal has other numbers, so only the name and date carry over.
  const from: GoalStart = type === start.type ? start : { type };
  const unit = GOALS[type].unit;
  const inUnit = unit ? ` (${unit})` : '';
  const current = goalState({ type, target: 1, km: from.km ?? 10, exercise: from.exercise, startDate: '0' }, days).cur;
  const suggested = type === 'weekly' || type === 'sessions' ? 0 : current != null ? Math.round(current * 10) / 10 : '';

  async function submit(form: FormData) {
    const s = (k: string) => String(form.get(k) ?? '').trim();
    const target = +s('target');
    const km = num(s('km'));
    const changed = !goal || +goal.target! !== target || goal.type !== type || (goal.km || 0) !== (km || 0);
    const saved = await save(
      `goals/${goal?.id ?? newId()}`,
      {
        pid: me.id,
        type,
        title: s('title'),
        km,
        exercise: s('exercise'),
        unit: s('unit'),
        start: +s('start'),
        target,
        date: s('date'),
        manual: num(s('manual')),
        startDate: goal?.startDate ?? today(),
        achievedOn: changed ? null : (goal.achievedOn ?? null),
      },
      'Goal saved',
    );
    if (saved) closeDialog();
  }

  return (
    <Form onSubmit={submit}>
      <h2 id="dlgt" style={{ marginBottom: 14 }}>
        {goal ? 'Edit goal' : 'New goal'}
      </h2>
      <div className="form">
        <Select
          label="Kind of goal"
          wrap="two"
          options={Object.entries(GOALS).map(([k, v]) => [k, v.name])}
          value={type}
          onChange={(e) => setType(e.target.value as GoalType)}
        />
        <Field label="Name" name="title" wrap="two" defaultValue={start.title} required maxLength={80} />
        {type === 'run' && (
          <Field
            label="Distance (km)"
            name="km"
            wrap="half"
            defaultValue={from.km ?? 10}
            required
            {...numeric(0.1, 500)}
          />
        )}
        {type === 'reps' && (
          <Field
            label="Exercise"
            name="exercise"
            wrap="half"
            defaultValue={from.exercise || 'Push-up'}
            required
            hint="Match the name you use when logging sets"
          />
        )}
        {type === 'custom' && (
          <Field
            label="Unit"
            name="unit"
            wrap="half"
            defaultValue={from.unit}
            maxLength={16}
            placeholder="cm, minutes"
          />
        )}
        <Field
          key={'start' + type}
          label={`Starting value${inUnit}`}
          name="start"
          wrap="half"
          defaultValue={from.start ?? suggested}
          required
          {...numeric(0, 1e6)}
        />
        <Field
          key={'target' + type}
          label={`Target${inUnit}`}
          name="target"
          wrap="half"
          defaultValue={text(from.target ?? (type === 'weight' ? me.targetWeight : ''))}
          required
          {...numeric(0, 1e6)}
        />
        <Field label="Target date" name="date" wrap="half" type="date" defaultValue={start.date} />
        <Field
          key={'manual' + type}
          label="Current value"
          name="manual"
          wrap="half"
          defaultValue={text(from.manual)}
          hint={type === 'custom' ? 'Update this as you go' : 'Optional. Otherwise read from your log.'}
          {...numeric(0, 1e6)}
        />
      </div>
      <DialogFoot save="Save goal" />
    </Form>
  );
}
