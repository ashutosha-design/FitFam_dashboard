import { useState } from 'react';
import { usePortal } from '../app/portal';
import { useUi } from '../app/ui';
import { CloseButton, DialogFoot, Field, Form, numeric, Select } from '../components/form';
import { num, today } from '../domain';
import { newId, text } from '../lib/format';
import { AIMS } from '../lib/options';
import type { ProfileDoc } from '../store/types';

const ACTIVITY: [string, string][] = [
  ['Sedentary', 'Sedentary (desk most of the day)'],
  ['Light', 'Light (some walking)'],
  ['Moderate', 'Moderate (active 3 to 5 days)'],
  ['Very active', 'Very active (most days, hard)'],
];

/** Edits a profile, or makes a new one. */
export function ProfileDialog({ profile: p }: { profile?: ProfileDoc }) {
  const { me, kg: weightNow, ownProfiles, save, selectPerson } = usePortal();
  const { openDialog, closeDialog } = useUi();
  const kgNow = p && p.id === me?.id ? weightNow : null;

  async function submit(form: FormData) {
    const s = (k: string) => String(form.get(k) ?? '').trim();
    const id = p?.id ?? newId();
    const data = {
      name: s('name'),
      dob: s('dob'),
      gender: s('gender'),
      height: num(s('height')),
      targetWeight: num(s('targetWeight')),
      targetDate: s('targetDate'),
      primaryGoal: s('primaryGoal'),
      activity: s('activity'),
      level: s('level'),
      goals: form.getAll('goals'),
      bodyType: s('bodyType'),
      stepTarget: num(s('stepTarget')),
      kcalTarget: num(s('kcalTarget')),
      waterTarget: num(s('waterTarget')),
      medical: s('medical'),
      ...(!p && { createdAt: Date.now() }),
    };
    if (!(await save(`profiles/${id}`, data, 'Profile saved'))) return;
    const kg = num(s('kg'));
    if (kg && kg !== kgNow) await save(`days/${id}_${today()}`, { pid: id, date: today(), kg });
    closeDialog();
    selectPerson(id);
  }

  return (
    <Form onSubmit={submit}>
      <h2 id="dlgt" style={{ marginBottom: 14 }}>
        {p ? 'Edit profile' : ownProfiles.length ? 'Add a person' : 'Create your profile'}
      </h2>
      <div className="form">
        <Field label="Name" name="name" wrap="half" defaultValue={p?.name} required maxLength={40} autoComplete="off" />
        <Field label="Date of birth" name="dob" wrap="half" type="date" max={today()} defaultValue={p?.dob} />
        <Select
          label="Gender"
          name="gender"
          wrap="half"
          blank="Choose"
          options={['Male', 'Female', 'Prefer not to say']}
          defaultValue={p?.gender}
        />
        <HeightField cm={p?.height ?? null} />
        <Field
          label="Current weight (kg)"
          name="kg"
          wrap="half"
          defaultValue={text(kgNow)}
          hint={p && 'Saves as a weigh-in for today if changed'}
          {...numeric(10, 400)}
        />
        <Field
          label="Target weight (kg)"
          name="targetWeight"
          wrap="half"
          defaultValue={text(p?.targetWeight)}
          {...numeric(10, 400)}
        />
        <Field label="Target date" name="targetDate" wrap="half" type="date" defaultValue={p?.targetDate} />
        <Select
          label="Primary goal"
          name="primaryGoal"
          wrap="half"
          blank="Choose"
          options={['Weight loss', 'Muscle gain', 'Endurance', 'General fitness']}
          defaultValue={p?.primaryGoal}
        />
        <Select
          label="Activity level"
          name="activity"
          wrap="half"
          blank="Choose"
          options={ACTIVITY}
          defaultValue={p?.activity}
        />
        <Select
          label="Fitness level"
          name="level"
          wrap="half"
          blank="Choose"
          options={['Beginner', 'Intermediate', 'Advanced']}
          defaultValue={p?.level}
        />
        <fieldset className="all" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 14, fontWeight: 600 }}>Overall goals, pick any</legend>
          {AIMS.map((aim) => (
            <label key={aim} className="ck">
              <input type="checkbox" name="goals" value={aim} defaultChecked={p?.goals?.includes(aim)} />
              {aim}
            </label>
          ))}
        </fieldset>
        <Select
          label="Body type (optional)"
          name="bodyType"
          wrap="half"
          blank="Skip"
          options={['Slim', 'Athletic', 'Average', 'Heavy set']}
          defaultValue={p?.bodyType}
        />
        <Field
          label="Daily step target"
          name="stepTarget"
          wrap="half"
          placeholder="8000"
          defaultValue={text(p?.stepTarget)}
          {...numeric(500, 100000, 1)}
        />
        <Field
          label="Calorie target"
          name="kcalTarget"
          wrap="half"
          hint="Blank works it out for you"
          defaultValue={text(p?.kcalTarget)}
          {...numeric(1000, 8000)}
        />
        <Field
          label="Water target (litres)"
          name="waterTarget"
          wrap="half"
          placeholder="2.5"
          defaultValue={text(p?.waterTarget)}
          {...numeric(0.5, 8)}
        />
        <label className="f all">
          Medical considerations (optional)
          <textarea name="medical" maxLength={500} defaultValue={p?.medical} />
          <small>Only you and the family admin can read this.</small>
        </label>
      </div>
      <DialogFoot save={p ? 'Save profile' : 'Create profile'}>
        {p && (
          <button type="button" className="txt" onClick={() => openDialog(<DeleteProfileDialog profile={p} />)}>
            Delete profile
          </button>
        )}
      </DialogFoot>
    </Form>
  );
}

/** Centimetres, or feet and inches. Typing in one fills the other. */
function HeightField({ cm: saved }: { cm: number | null }) {
  const split = (cm: number) => {
    const inches = Math.round(cm / 2.54);
    return [String(Math.floor(inches / 12)), String(inches % 12)];
  };
  const [cm, setCm] = useState(saved ? String(Math.round(saved * 10) / 10) : '');
  const [[ft, inch], setFeet] = useState(saved ? split(saved) : ['', '']);
  const typeCm = (v: string) => {
    setCm(v);
    setFeet(v ? split(+v) : ['', '']);
  };
  const typeFeet = (f: string, i: string) => {
    setFeet([f, i]);
    setCm(f ? String(Math.round((+f * 12 + +i) * 25.4) / 10) : '');
  };
  const row = { flexWrap: 'nowrap' } as const;
  return (
    <div className="stk half" style={{ gap: 4 }}>
      <label className="f">
        Height
        <span className="act" style={row}>
          <input
            name="height"
            placeholder="cm"
            aria-label="Height in cm"
            value={cm}
            {...numeric(40, 250)}
            onChange={(e) => typeCm(e.target.value)}
          />
        </span>
      </label>
      <span className="act" style={row}>
        <input
          placeholder="ft"
          aria-label="Height, feet"
          value={ft}
          {...numeric(1, 8, 1)}
          onChange={(e) => typeFeet(e.target.value, inch)}
        />
        <input
          placeholder="in"
          aria-label="Height, inches"
          value={inch}
          {...numeric(0, 11.9)}
          onChange={(e) => typeFeet(ft, e.target.value)}
        />
      </span>
    </div>
  );
}

function DeleteProfileDialog({ profile: p }: { profile: ProfileDoc }) {
  const { remove } = usePortal();
  const { toast, closeDialog } = useUi();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <h2 id="dlgt">Delete {p.name}'s profile?</h2>
      <p style={{ margin: '10px 0 16px' }}>
        Every workout, meal, weigh-in and goal logged for {p.name} is deleted. This cannot be undone.
      </p>
      <div className="act">
        <button
          type="button"
          className="pri"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            if (await remove(`profiles/${p.id}`)) {
              closeDialog();
              toast('Profile deleted');
            } else setBusy(false);
          }}
        >
          Delete everything
        </button>
        <CloseButton>Keep it</CloseButton>
      </div>
    </>
  );
}
