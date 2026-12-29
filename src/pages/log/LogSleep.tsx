import { useRemembered } from '../../app/memory';
import { usePerson } from '../../app/portal';
import { Field, LogForm, More, NoteBox, numeric, Submit } from '../../components/form';
import { Segmented } from '../../components/ui';
import { type ISODate, num, sleepOf } from '../../domain';
import { hoursMinutes, text } from '../../lib/format';
import { DayNumber } from './LogWorkout';

const QUALITY: [number, string][] = [
  [1, 'Bad'],
  [2, 'Poor'],
  [3, 'Okay'],
  [4, 'Good'],
  [5, 'Great'],
];
interface SleepDraft {
  bed?: string;
  wake?: string;
  quality?: number;
  wakes?: string;
  score?: string;
  notes?: string;
}

export default function LogSleep({ date }: { date: ISODate }) {
  const { days, targets, saveDay, readOnly } = usePerson();
  const [draft, setDraft] = useRemembered<SleepDraft>('sleep-' + date, {});
  const saved = days[date]?.sleep;
  const set = (patch: SleepDraft) => setDraft((d) => ({ ...d, ...patch }));
  const s = { ...saved, ...draft };
  // New times replace the hours a watch reported.
  const sleep = {
    bed: s.bed ?? '',
    wake: s.wake ?? '',
    quality: num(s.quality),
    wakes: num(s.wakes),
    score: num(s.score),
    hours: draft.bed || draft.wake ? null : num(saved?.hours),
  };
  const result = sleepOf({ sleep }, targets.sleep);

  return (
    <div className="cols">
      <LogForm
        className="card form"
        onSubmit={async () => {
          if (await saveDay(date, { sleep: { ...sleep, notes: text(s.notes).trim() } }, 'Sleep saved')) setDraft({});
        }}
      >
        <div className="huge">
          <Field
            label="Went to bed"
            type="time"
            required
            value={text(s.bed)}
            onChange={(e) => set({ bed: e.target.value })}
          />
        </div>
        <div className="huge">
          <Field
            label="Woke up"
            type="time"
            required
            value={text(s.wake)}
            onChange={(e) => set({ wake: e.target.value })}
          />
        </div>
        <div className="all stk" style={{ gap: 5 }}>
          <b className="sm">How was it?</b>
          <Segmented options={QUALITY} value={sleep.quality} onChange={(quality) => set({ quality })} />
        </div>
        <NoteBox
          value={text(s.notes)}
          placeholder="Late coffee, woke up thirsty…"
          onChange={(notes) => set({ notes })}
        />
        <More id="sleep" label="More details">
          <div className="form">
            <Field
              label="Times awake"
              value={text(s.wakes)}
              {...numeric(0, 30, 1)}
              onChange={(e) => set({ wakes: e.target.value })}
            />
            <Field
              label="Watch sleep score"
              hint="Replaces our estimate"
              value={text(s.score)}
              {...numeric(1, 100, 1)}
              onChange={(e) => set({ score: e.target.value })}
            />
          </div>
        </More>
        <div className="all act">
          <Submit className="pri big">Save sleep</Submit>
          {saved && !readOnly && (
            <button
              type="button"
              className="big"
              onClick={() => {
                setDraft({});
                void saveDay(date, { sleep: null }, 'Deleted', () => saveDay(date, { sleep: saved }));
              }}
            >
              Delete
            </button>
          )}
        </div>
      </LogForm>
      <div className="stk" style={{ gap: 16 }}>
        <div className="card nums" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div>
            <span>Sleep score</span>
            <b>{result ? result.score : '–'}</b>
          </div>
          <div>
            <span>Time asleep</span>
            <b>{result ? hoursMinutes(result.h) : '–'}</b>
          </div>
        </div>
        <DayNumber
          date={date}
          field="rhr"
          label="Resting heart rate (bpm)"
          saved={days[date]?.rhr}
          min={25}
          max={200}
        />
      </div>
    </div>
  );
}
