import { useState } from 'react';
import { useRemember, useRemembered } from '../../app/memory';
import { usePerson } from '../../app/portal';
import { useUi } from '../../app/ui';
import { Field, LogForm, More, NoteBox, numeric, Select, Submit } from '../../components/form';
import { DeleteButton, Segmented } from '../../components/ui';
import { WorkoutItem } from '../../components/WorkoutItem';
import {
  ACT,
  ACTIVITIES,
  activity,
  type Intensity,
  type ISODate,
  items,
  num,
  pad,
  type Place,
  sorted,
  today,
  workoutKcal,
  type WorkoutSet,
} from '../../domain';
import { clock, newId, niceDate, text } from '../../lib/format';
import { EQUIPMENT, EXERCISES, MUSCLES } from '../../lib/options';
import { DayMark } from './DayMark';
import { BLANK_SET, blankWorkout, draftOf, type SetDraft, type WorkoutDraft } from './workoutDraft';

const PLACES: [Place, string][] = [
  ['Home', 'Home'],
  ['Gym', 'Gym'],
  ['Outdoor', 'Outdoor'],
];
const EFFORT: [Intensity, string][] = [
  ['low', 'Easy'],
  ['moderate', 'Moderate'],
  ['vigorous', 'Hard'],
];
const WITH_DISTANCE = ['iwt', 'walk', 'run', 'treadmill', 'cycle', 'hike', 'swim', 'elliptical', 'rowing', 'gym_bike'];

export default function LogWorkout({ date }: { date: ISODate }) {
  const { days, kg, saveDay, readOnly } = usePerson();
  const [saved, setDraft] = useRemembered<WorkoutDraft>('workout', blankWorkout);
  const remember = useRemember();
  // Opening a workout to change it also opens the sections that hold its details.
  const [opened, setOpened] = useState(0);
  const day = days[date];
  const logged = items(day?.workouts);
  // A workout being changed belongs to its own day.
  const w = saved.id && !day?.workouts?.[saved.id] ? blankWorkout() : saved;

  const set = (patch: Partial<WorkoutDraft>) => setDraft({ ...w, ...patch });
  const a = ACT[w.type];
  const strength = a.kind === 'strength';
  const distance = WITH_DISTANCE.includes(w.type);
  const estimate = workoutKcal(w.type, w.intensity, +w.min || 0, kg);
  const named = w.sets.filter((s) => s.ex).length;
  const last =
    !w.id &&
    sorted(days)
      .reverse()
      .flatMap((k) => items(days[k].workouts))
      .find((x) => !x.src);

  const chooseType = (type: string) => {
    const next = ACT[type];
    const usual: Intensity =
      next.kind === 'mobility' ? 'low' : ['run', 'zumba'].includes(type) ? 'vigorous' : 'moderate';
    set({
      type,
      intensity: w.id ? w.intensity : usual,
      sets: next.kind === 'strength' && !w.sets.length ? [BLANK_SET] : w.sets,
    });
  };

  async function submit() {
    const sets: Record<string, WorkoutSet | null> = {};
    if (strength) {
      w.sets
        .filter((s) => s.ex.trim() && num(s.reps))
        .forEach((s, i) => {
          sets['s' + pad(i)] = { ex: s.ex.trim(), reps: +s.reps, kg: num(s.kg) || 0 };
        });
    }
    // Saves are merged, so a set that was removed has to be cleared by name.
    if (w.id) for (const k of Object.keys(day?.workouts?.[w.id]?.sets ?? {})) sets[k] ??= null;
    const workout = {
      type: w.type,
      min: num(w.min),
      intensity: w.intensity,
      kcal: num(w.kcal) ?? estimate,
      start: w.start || (date === today() && !w.id ? clock() : ''),
      km: num(w.km),
      hr: num(w.hr),
      rounds: w.type === 'surya' ? num(w.rounds) : null,
      link: a.place === 'Home' ? w.link.trim() : '',
      notes: w.notes.trim(),
      equip: strength ? w.equip : '',
      muscles: strength ? w.muscles : {},
      sets,
      src: w.src,
    };
    if (await saveDay(date, { workouts: { [w.id ?? newId()]: workout } }, 'Workout saved'))
      setDraft(blankWorkout({ type: w.type, intensity: w.intensity }));
  }

  return (
    <>
      <DayMark
        date={date}
        kind="rest"
        title="Recovery day"
        text={day?.rest ? 'Resting. Your streak is safe.' : 'Rest without losing your streak'}
      />
      <div className="cols">
        <LogForm className="card form" onSubmit={submit}>
          <div className="all">
            <Segmented
              options={PLACES}
              value={a.place}
              onChange={(place) => set({ type: ACTIVITIES.find((x) => x.place === place)!.id })}
            />
          </div>
          <div className="all chips">
            {ACTIVITIES.filter((x) => x.place === a.place).map((x) => (
              <button
                key={x.id}
                type="button"
                className={x.id === w.type ? 'on' : ''}
                aria-pressed={x.id === w.type}
                onClick={() => chooseType(x.id)}
              >
                {x.name.replace(/ at (home|gym)/, '')}
              </button>
            ))}
          </div>
          <div className={`huge ${distance || w.type === 'surya' ? '' : 'all'}`}>
            <Field
              label="Minutes"
              value={w.min}
              required
              {...numeric(1, 1000)}
              onChange={(e) => set({ min: e.target.value })}
            />
          </div>
          {distance && (
            <div className="huge">
              <Field
                label="Distance (km)"
                value={w.km}
                {...numeric(0, 500)}
                onChange={(e) => set({ km: e.target.value })}
              />
            </div>
          )}
          {w.type === 'surya' && (
            <div className="huge">
              <Field
                label="Rounds"
                value={w.rounds}
                {...numeric(0, 500, 1)}
                onChange={(e) => set({ rounds: e.target.value })}
              />
            </div>
          )}
          <div className="all chips">
            {[15, 20, 30, 45, 60].map((m) => (
              <button key={m} type="button" onClick={() => set({ min: String(m) })}>
                {m} min
              </button>
            ))}
          </div>
          <div className="all stk" style={{ gap: 5 }}>
            <b className="sm">Effort</b>
            <Segmented options={EFFORT} value={w.intensity} onChange={(intensity) => set({ intensity })} />
          </div>
          {strength && (
            <More key={`sets${opened}`} id="sets" label={`Exercises and sets${named ? ` (${named})` : ''}`}>
              <Sets draft={w} set={set} />
            </More>
          )}
          <More key={`more${opened}`} id="workout" label="More details">
            <div className="form">
              <Field
                label="Start time"
                type="time"
                hint="Blank means now"
                value={w.start}
                onChange={(e) => set({ start: e.target.value })}
              />
              <Field
                label="Calories"
                hint="Blank uses the estimate"
                placeholder={estimate ? String(estimate) : 'Estimated'}
                value={w.kcal}
                {...numeric(0, 9000)}
                onChange={(e) => set({ kcal: e.target.value })}
              />
              <Field
                label="Average heart rate"
                value={w.hr}
                {...numeric(30, 240, 1)}
                onChange={(e) => set({ hr: e.target.value })}
              />
              {strength && (
                <Select
                  label="Equipment"
                  blank="Not set"
                  options={EQUIPMENT}
                  value={w.equip}
                  onChange={(e) => set({ equip: e.target.value })}
                />
              )}
              {a.place === 'Home' && (
                <div className="all">
                  <Field
                    label="YouTube link"
                    type="url"
                    placeholder="https://youtu.be/…"
                    value={w.link}
                    onChange={(e) => set({ link: e.target.value })}
                  />
                </div>
              )}
            </div>
          </More>
          <NoteBox value={w.notes} placeholder="How did it feel?" onChange={(notes) => set({ notes })} />
          <div className="all act">
            <Submit className="pri big">{w.id ? 'Save changes' : 'Save workout'}</Submit>
            {w.id ? (
              <button type="button" className="big" onClick={() => setDraft(blankWorkout())}>
                Cancel
              </button>
            ) : (
              last &&
              !readOnly && (
                <button
                  type="button"
                  className="big"
                  onClick={() => setDraft({ ...draftOf(last), id: null, start: '' })}
                >
                  Repeat last
                </button>
              )
            )}
          </div>
        </LogForm>
        <div className="stk" style={{ gap: 16 }}>
          <div className="card">
            <h2>{niceDate(date)}</h2>
            {logged.length ? (
              <ul className="rows">
                {logged.map((x) => (
                  <WorkoutItem key={x.id} workout={x}>
                    {!readOnly && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            remember('open-sets', true);
                            remember('open-workout', true);
                            setOpened((n) => n + 1);
                            setDraft(draftOf(x));
                            scrollTo(0, 0);
                          }}
                        >
                          Edit
                        </button>
                        <DeleteButton
                          name={activity(x.type).name}
                          onClick={() => {
                            const { id, ...old } = x;
                            if (w.id === id) setDraft(blankWorkout());
                            void saveDay(date, { workouts: { [id]: null } }, 'Deleted', () =>
                              saveDay(date, { workouts: { [id]: old } }),
                            );
                          }}
                        />
                      </>
                    )}
                  </WorkoutItem>
                ))}
              </ul>
            ) : (
              <p className="sm" style={{ marginTop: 8 }}>
                No workout yet.
              </p>
            )}
          </div>
          <Steps date={date} />
        </div>
      </div>
    </>
  );
}

function Sets({ draft: w, set }: { draft: WorkoutDraft; set: (patch: Partial<WorkoutDraft>) => void }) {
  const change = (i: number, patch: Partial<SetDraft>) =>
    set({ sets: w.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <div className="stk">
      <div className="chips">
        {MUSCLES.map((m) => (
          <button
            key={m}
            type="button"
            className={w.muscles[m] ? 'on' : ''}
            aria-pressed={!!w.muscles[m]}
            onClick={() => set({ muscles: { ...w.muscles, [m]: !w.muscles[m] } })}
          >
            {m}
          </button>
        ))}
      </div>
      <datalist id="exercises">
        {EXERCISES.map((e) => (
          <option key={e}>{e}</option>
        ))}
      </datalist>
      <div>
        {w.sets.map((s, i) => (
          <div key={i} className="set">
            <input
              list="exercises"
              placeholder="Exercise"
              aria-label="Exercise"
              value={s.ex}
              onChange={(e) => change(i, { ex: e.target.value })}
            />
            <input
              {...numeric(0, 999, 1)}
              placeholder="Reps"
              aria-label="Reps"
              value={s.reps}
              onChange={(e) => change(i, { reps: e.target.value })}
            />
            <input
              {...numeric(0, 999)}
              placeholder="kg"
              aria-label="Weight in kg"
              value={s.kg}
              onChange={(e) => change(i, { kg: e.target.value })}
            />
            <button
              type="button"
              className="x"
              aria-label="Remove set"
              onClick={() => set({ sets: w.sets.filter((_, j) => j !== i) })}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div>
        <button
          type="button"
          onClick={() => set({ sets: [...w.sets, { ...(w.sets[w.sets.length - 1] ?? BLANK_SET) }] })}
        >
          Add set
        </button>
      </div>
    </div>
  );
}

function Steps({ date }: { date: ISODate }) {
  const { days, targets } = usePerson();
  return (
    <DayNumber
      date={date}
      field="steps"
      label="Steps"
      saved={days[date]?.steps}
      max={200000}
      placeholder={String(targets.steps)}
    />
  );
}

interface DayNumberProps {
  date: ISODate;
  field: 'steps' | 'rhr';
  label: string;
  saved: number | null | undefined;
  min?: number;
  max: number;
  placeholder?: string;
}
/** One number for the day with its own Save button. */
export function DayNumber({ date, field, label, saved, min = 0, max, placeholder }: DayNumberProps) {
  const { saveDay } = usePerson();
  const { toast } = useUi();
  const [typed, setTyped] = useRemembered<string | null>(`${field}-${date}`, null);
  return (
    <LogForm
      className="card act"
      style={{ alignItems: 'end', flexWrap: 'nowrap' }}
      onSubmit={async () => {
        if (typed == null) return toast('Enter a number first.');
        if (await saveDay(date, { [field]: num(typed) }, 'Saved')) setTyped(null);
      }}
    >
      <div style={{ flex: 1 }}>
        <Field
          label={label}
          placeholder={placeholder}
          value={typed ?? text(saved)}
          {...numeric(min, max, 1)}
          onChange={(e) => setTyped(e.target.value)}
        />
      </div>
      <Submit style={{ minHeight: 48 }}>Save</Submit>
    </LogForm>
  );
}
