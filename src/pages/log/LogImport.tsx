import { type DragEvent, useState } from 'react';
import { reason, usePerson } from '../../app/portal';
import { useUi } from '../../app/ui';
import { addDays, age, today } from '../../domain';
import { nf } from '../../lib/format';
import { prefs } from '../../lib/prefs';
import { dropDuplicates, type ImportResult, readWatchFiles } from '../../lib/watchImport';
import type { Change } from '../../store/types';

const KINDS: Record<string, [string, string]> = {
  workouts: ['workout', 'workouts'],
  steps: ['day of steps', 'days of steps'],
  sleep: ['night of sleep', 'nights of sleep'],
  rhr: ['resting heart rate', 'resting heart rates'],
  kg: ['weigh-in', 'weigh-ins'],
  im: ['day of intensity minutes', 'days of intensity minutes'],
};
const CHUNK = 50;

export default function LogImport() {
  const { me, days, kg, store } = usePerson();
  const { toast } = useUi();
  const [busy, setBusy] = useState('');
  const [found, setFound] = useState<(ImportResult & { skipped: number }) | null>(null);
  const [miles, setMiles] = useState(() => !!prefs.get('miles'));
  const [range, setRange] = useState(365);
  const [over, setOver] = useState(false);

  async function read(files: File[]) {
    if (!files.length || busy) return;
    setFound(null);
    setBusy('Reading files…');
    const result = await readWatchFiles(files, {
      age: age(me.dob),
      kg,
      miles,
      loadZip: async () => (await import('jszip')).default,
    });
    const skipped = dropDuplicates(result.days, days);
    if (skipped) {
      result.seen.workouts -= skipped;
      if (!result.seen.workouts) delete result.seen.workouts;
    }
    setFound({ ...result, skipped });
    setBusy('');
  }

  async function addToLog() {
    if (!found) return;
    const from = Object.keys(found.days).length > 90 ? addDays(today(), -range) : '';
    const changes = Object.entries(found.days)
      .filter(([date, d]) => {
        const { workouts, ...rest } = d;
        return date >= from && (Object.keys(rest).length || Object.keys(workouts ?? {}).length);
      })
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, d]): Change => [`days/${me.id}_${date}`, { pid: me.id, date, ...d }]);
    let done = 0;
    try {
      for (; done < changes.length; done += CHUNK) {
        setBusy(`Saving day ${done + 1} of ${changes.length}`);
        await store.mergeAll(changes.slice(done, done + CHUNK));
      }
      toast(`Added ${changes.length} days from your watch`);
    } catch (e) {
      console.error(e);
      toast(`Stopped after ${done} days. ${reason(e)}`);
    }
    setBusy('');
    setFound(null);
  }

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      void read([...e.dataTransfer.files]);
    },
  };
  const kinds = Object.entries(found?.seen ?? {});
  return (
    <div className="cols eq">
      <div className="card stk">
        <label className={`drop ${over ? 'over' : ''}`} {...drop}>
          <h2>{busy || 'Choose or drop files'}</h2>
          <p className="sm">CSV, ZIP, TCX, GPX or Garmin JSON</p>
          <input
            type="file"
            multiple
            accept=".csv,.zip,.tcx,.gpx,.json,.txt"
            disabled={!!busy}
            style={{ maxWidth: 320 }}
            onChange={(e) => read([...(e.target.files ?? [])])}
          />
        </label>
        <label className="ck">
          <input
            type="checkbox"
            checked={miles}
            onChange={(e) => {
              setMiles(e.target.checked);
              prefs.set('miles', e.target.checked ? '1' : '');
            }}
          />{' '}
          My Garmin distances are in miles
        </label>
        {found && !busy && !kinds.length && (
          <div>
            <h3>No activity found in that file</h3>
            <p className="sm">FIT files are not supported yet.</p>
          </div>
        )}
        {found && !busy && kinds.length > 0 && (
          <div className="stk">
            <h3>Found {kinds.map(([k, n]) => `${nf(n)} ${(KINDS[k] ?? [k, k])[n === 1 ? 0 : 1]}`).join(', ')}</h3>
            {found.skipped > 0 && <p className="sm">{found.skipped} already logged by hand will be skipped.</p>}
            {Object.keys(found.days).length > 90 && (
              <label className="f">
                How much to bring in
                <select value={range} onChange={(e) => setRange(+e.target.value)}>
                  <option value={90}>Last 90 days</option>
                  <option value={365}>Last 12 months</option>
                  <option value={99999}>Everything</option>
                </select>
              </label>
            )}
            <div className="act">
              <button type="button" className="pri big" onClick={addToLog}>
                Add to my log
              </button>
              <button type="button" className="big" onClick={() => setFound(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {!!found?.unread.length && <p className="sm">Could not read: {found.unread.join(', ')}</p>}
      </div>
      <div className="card stk">
        <h2>Garmin</h2>
        <p>
          Open{' '}
          <a href="https://connect.garmin.com/modern/activities" target="_blank" rel="noopener">
            Garmin Connect activities
          </a>{' '}
          on a computer and choose Export CSV.
        </p>
        <h2>Samsung</h2>
        <p>In Samsung Health, go to Settings, then Download personal data. ZIP the folder and upload it here.</p>
        <p className="sm">Uploading the same file twice does not double your entries.</p>
      </div>
    </div>
  );
}
