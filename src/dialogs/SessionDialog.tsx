import { useCallback, useEffect, useRef, useState } from 'react';
import { usePerson } from '../app/portal';
import { useUi } from '../app/ui';
import { type Practice, sum, today, workoutKcal } from '../domain';
import { clock, minSec, newId } from '../lib/format';

function beep(audio: AudioContext | null) {
  try {
    if (audio) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = 660;
      volume.gain.setValueAtTime(0.15, audio.currentTime);
      volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.7);
      tone.connect(volume).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + 0.7);
    }
    navigator.vibrate?.(200);
  } catch {
    /* sound is a bonus */
  }
}

/** Guided timer. It reads the clock, so it stays right if the phone sleeps. */
export function SessionDialog({ practice: q }: { practice: Practice }) {
  const { me, kg, saveDay } = usePerson();
  const { closeDialog } = useUi();
  const phases = q.phases ?? [];
  const cycle = sum(phases.map((p) => p[1]));
  const total = cycle * (q.rounds ?? 1);
  const [startedAt] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);
  const audio = useRef<AudioContext | null>(null);
  const finished = useRef(false);
  const breathing = q.id === 'breath';

  const finish = useCallback(
    (seconds: number) => {
      if (finished.current) return;
      finished.current = true;
      closeDialog();
      if (q.id !== 'iwt') return void saveDay(today(), { practice: { [q.id]: true } }, `${q.name} done`);
      const min = Math.max(1, Math.round(seconds / 60));
      const id = newId();
      const workout = {
        type: 'iwt',
        min,
        intensity: 'moderate',
        kcal: workoutKcal('iwt', 'moderate', min, kg),
        start: clock(new Date(startedAt)),
      };
      void saveDay(today(), { workouts: { [id]: workout } }, `${min} min interval walk saved`, () =>
        saveDay(today(), { workouts: { [id]: null } }),
      );
    },
    [closeDialog, saveDay, q, kg, startedAt],
  );

  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let closed = false;
    try {
      audio.current = new AudioContext();
    } catch {
      /* no sound here */
    }
    navigator.wakeLock
      ?.request('screen')
      .then((l) => {
        if (closed) void l.release();
        else lock = l;
      })
      .catch(() => {});
    const t = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 200);
    return () => {
      closed = true;
      clearInterval(t);
      lock?.release().catch(() => {});
      // Leaves time for the last beep.
      const a = audio.current;
      setTimeout(() => void a?.close().catch(() => {}), 1000);
      audio.current = null;
    };
  }, [startedAt]);

  useEffect(() => {
    if (elapsed < total) return;
    beep(audio.current);
    finish(total);
  }, [elapsed, total, finish]);

  const now = Math.min(elapsed, total - 0.001);
  let within = now % cycle;
  let i = 0;
  while (within >= phases[i][1]) within -= phases[i++][1];
  const [name, length] = phases[i];
  const left = Math.ceil(length - within);

  const phase = useRef(i);
  useEffect(() => {
    if (phase.current !== i && !breathing) beep(audio.current);
    phase.current = i;
  }, [i, breathing]);

  // The circle grows while breathing in and shrinks while breathing out.
  const share = within / length;
  const scale = i === 0 ? 0.55 + 0.45 * share : 1 - 0.45 * share;
  return (
    <div className="ses">
      <h2 id="dlgt">{q.name}</h2>
      <p id="sesp" role="status">
        {name}
      </p>
      {breathing ? (
        <div className="orb">
          <i style={{ transform: `scale(${scale})` }} />
          <b>{left}</b>
        </div>
      ) : (
        <b className="clock">{minSec(left)}</b>
      )}
      <div className="bar">
        <i style={{ width: `${(now / total) * 100}%` }} />
      </div>
      <span className="sm">{minSec(Math.ceil(total - now))} left</span>
      {q.id === 'iwt' && (
        <p className="sm">
          Brisk means you can talk, but not sing.
          {me.medical ? ' Stay within what your doctor has cleared.' : ''}
        </p>
      )}
      <div className="act">
        <button type="button" className="pri big" onClick={() => finish(elapsed)}>
          Finish now
        </button>
        <button type="button" className="big" onClick={closeDialog}>
          Cancel
        </button>
      </div>
    </div>
  );
}
