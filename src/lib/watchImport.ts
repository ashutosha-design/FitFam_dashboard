// Reads files exported from Garmin Connect and Samsung Health into { 'YYYY-MM-DD': dayFields }.
// Columns are matched by name, never by position, because both vendors add and reorder them.
import type JSZipType from 'jszip';
import {
  avg,
  type Day,
  type Days,
  type Intensity,
  iso,
  items,
  num,
  pad,
  type Sleep,
  today,
  type Workout,
  workoutKcal,
} from '../domain';

type Fields = Partial<Omit<Day, 'workouts'>> & { workouts?: Record<string, Workout> };
export type ImportedDays = Record<string, Fields>;
export interface ImportContext {
  age: number | null;
  kg: number | null;
  /** Garmin distances are in miles. */
  miles: boolean;
  loadZip: () => Promise<typeof JSZipType>;
}
export interface ImportResult {
  days: ImportedDays;
  /** How many of each kind were found. */
  seen: Record<string, number>;
  unread: string[];
}
interface FoundWorkout {
  at: Date;
  type: string;
  min: number;
  km?: number | null;
  kcal?: number | null;
  hr?: number | null;
  title?: string | null;
  src: string;
}
type Cell = string | null | undefined;
type Get = (kind: 'text' | 'arraybuffer') => Promise<string | ArrayBuffer>;

export function csv(text: string): string[][] {
  const rows: string[][] = [];
  let r: string[] = [],
    f = '',
    q = false;
  const start = text.slice(0, 2000),
    delim = start.split(';').length > start.split(',').length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      r.push(f);
      f = '';
    } else if (c === '\n') {
      r.push(f.replace(/\r$/, ''));
      rows.push(r);
      r = [];
      f = '';
    } else f += c;
  }
  if (f || r.length) {
    r.push(f);
    rows.push(r);
  }
  return rows.filter((x) => x.some((y) => y.trim()));
}
const n = (v: unknown): number | null => {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s || /^-+$/.test(s)) return null;
  return num(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s.replace(/^(\d+),(\d+)$/, '$1.$2'));
};
const secs = (v: Cell): number | null => {
  if (v == null) return null;
  const p = String(v).trim().split(':').map(Number);
  if (p.some(isNaN)) return null;
  return p.reduce((a, b) => a * 60 + b, 0);
};
const wantedType = (label: Cell): string => {
  const s = String(label || '').toLowerCase();
  for (const [rx, t] of [
    [/treadmill/, 'treadmill'],
    [/ellipt/, 'elliptical'],
    [/row/, 'rowing'],
    [/indoor.*(cycl|bik)|spin|virtual.*ride|exercise bike|stationary/, 'gym_bike'],
    [/cycl|bik/, 'cycle'],
    [/hik|trek/, 'hike'],
    [/run|jog/, 'run'],
    [/walk/, 'walk'],
    [/yoga|pilates/, 'yoga'],
    [/stretch|mobility|breath/, 'stretch'],
    [/dance|zumba|aerobic/, 'zumba'],
    [/strength|weight|gym|circuit|hiit/, 'gym_strength'],
    [/swim/, 'swim'],
  ] as [RegExp, string][])
    if (rx.test(s)) return t;
  return 'sport';
};
const SAMSUNG: Record<string, string> = {
  1001: 'walk',
  1002: 'run',
  11007: 'cycle',
  13001: 'hike',
  9002: 'yoga',
  9001: 'yoga',
  10001: 'stretch',
  8002: 'zumba',
  12001: 'zumba',
  15002: 'gym_strength',
  10007: 'gym_strength',
  15005: 'treadmill',
  15006: 'elliptical',
  15004: 'rowing',
  14010: 'rowing',
  15003: 'gym_bike',
  14001: 'swim',
};
const intensityFor = (hr: number | null | undefined, age: number | null, type: string): Intensity => {
  if (hr && age) {
    const p = hr / (220 - age);
    return p >= 0.77 ? 'vigorous' : p >= 0.64 ? 'moderate' : 'low';
  }
  return ['stretch', 'yoga'].includes(type) ? 'low' : type === 'run' ? 'vigorous' : 'moderate';
};

function reader(ctx: ImportContext, unread: string[]) {
  const days: ImportedDays = {},
    seen: Record<string, number> = {};
  const day = (d: string) => (days[d] = days[d] || {});
  const count = (k: string) => {
    seen[k] = (seen[k] || 0) + 1;
  };
  const okDate = (d: string) => /^20\d\d-\d\d-\d\d$/.test(d) && d <= today();
  function workout({ at, type, min, km, kcal, hr, title, src }: FoundWorkout) {
    const date = iso(at);
    if (!okDate(date) || !(min >= 1)) return;
    const start = pad(at.getHours()) + ':' + pad(at.getMinutes()),
      intensity = intensityFor(hr, ctx.age, type);
    const w: Workout = {
      type,
      start,
      min: Math.round(min * 10) / 10,
      intensity,
      src,
      kcal: Math.round(kcal || workoutKcal(type, intensity, min, ctx.kg)),
    };
    if (km && km > 0.05) w.km = Math.round(km * 100) / 100;
    if (hr) w.hr = Math.round(hr);
    if (title) w.notes = String(title).slice(0, 80);
    const d = day(date);
    d.workouts = d.workouts || {};
    const id = 'imp-' + date + '-' + start.replace(':', '') + '-' + type;
    if (!d.workouts[id]) count('workouts');
    d.workouts[id] = w;
  }
  const field = (date: string, k: 'steps' | 'rhr' | 'im' | 'kg', v: number | null | undefined, mode?: 'max') => {
    if (!okDate(date) || v == null || !(v > 0)) return;
    const d = day(date);
    if (d[k] == null) count(k);
    const had = d[k];
    d[k] = mode === 'max' && had != null ? Math.max(had, v) : v;
  };
  function sleep(date: string, s: Sleep & { hours: number }) {
    if (!okDate(date) || !(s.hours > 1)) return;
    const d = day(date);
    if (d.sleep && (d.sleep.hours ?? 0) >= s.hours) return;
    if (!d.sleep) count('sleep');
    d.sleep = { ...s, hours: Math.round(s.hours * 100) / 100, src: 'watch' };
  }

  function samsungTime(v: Cell, off: Cell) {
    if (!v) return null;
    let t;
    if (/^\d{12,}$/.test(v)) t = +v;
    else {
      const m = String(v).match(/(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/);
      if (!m) return null;
      t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    }
    const o = String(off || '').match(/([+-])(\d\d):?(\d\d)/),
      mins = o ? (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]) : -new Date(t).getTimezoneOffset();
    const u = new Date(t + mins * 6e4);
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes());
  }
  function samsung(name: string, rows: string[][]) {
    const head = rows[1].map((h) => h.trim().split('.').pop()!);
    const kind = rows[0][0] + ' ' + name;
    for (const r of rows.slice(2)) {
      const o: Record<string, string | undefined> = {};
      head.forEach((h, i) => {
        if (o[h] == null || o[h] === '') o[h] = r[i];
      });
      if (/exercise/.test(kind) && o.exercise_type) {
        const at = samsungTime(o.start_time, o.time_offset);
        if (at)
          workout({
            at,
            type: SAMSUNG[o.exercise_type] || 'sport',
            min: (n(o.duration) ?? 0) / 6e4,
            km: (n(o.distance) ?? 0) / 1000,
            kcal: n(o.calorie),
            hr: n(o.mean_heart_rate),
            title: o.title,
            src: 'samsung',
          });
      } else if (/pedometer_day_summary|step_daily_trend/.test(kind)) {
        const at = samsungTime(o.day_time, '+00:00');
        if (at) field(iso(at), 'steps', n(o.step_count) || n(o.count), 'max');
      } else if (/shealth\.sleep|health\.sleep|activity\.sleep/.test(kind) && !/stage|raw/.test(kind)) {
        const a = samsungTime(o.start_time, o.time_offset),
          b = samsungTime(o.end_time, o.time_offset);
        if (a && b) {
          const s: Sleep & { hours: number } = {
            hours: (+b - +a) / 36e5,
            bed: pad(a.getHours()) + ':' + pad(a.getMinutes()),
            wake: pad(b.getHours()) + ':' + pad(b.getMinutes()),
          };
          const sc = n(o.sleep_score);
          if (sc) s.score = sc;
          sleep(iso(b), s);
        }
      } else if (/health\.weight/.test(kind)) {
        const at = samsungTime(o.start_time, o.time_offset);
        if (at) {
          const d = iso(at);
          field(d, 'kg', n(o.weight));
          const b: NonNullable<Day['body']> = {};
          if (n(o.body_fat)) b.fat = n(o.body_fat);
          if (n(o.skeletal_muscle_mass)) b.muscle = n(o.skeletal_muscle_mass);
          if (Object.keys(b).length && okDate(d)) day(d).body = { ...(day(d).body || {}), ...b };
        }
      }
    }
  }
  const anyDate = (cell: Cell) => {
    const v = String(cell || '').trim(),
      m = v.match(/^(\d{4})-(\d\d)-(\d\d)/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const t = new Date(v);
    return /[a-z]{3}/i.test(v) && /\d{4}/.test(v) && !isNaN(+t) ? iso(t) : '';
  };
  function table(rows: string[][]) {
    let hi = rows.findIndex((r) =>
      r.some((c) => /^\W*(date|activity type|day|sleep score 4 weeks|time period)/i.test(c)),
    );
    if (hi < 0) hi = 0;
    const h = rows[hi].map((x) =>
        x
          .replace(/^\uFEFF/, '')
          .trim()
          .toLowerCase(),
      ),
      col = (rx: RegExp) => h.findIndex((x) => rx.test(x));
    const cd = Math.max(0, col(/^(date|day)|start time/)),
      ct = col(/^activity type$/),
      g = (r: string[], i: number): Cell => (i < 0 ? null : r[i]);
    if (ct >= 0) {
      const c = {
        t: col(/^title$/),
        km: col(/^distance/),
        cal: col(/^calories/),
        time: col(/^time$|^duration$/),
        hr: col(/^avg hr|average heart/),
      };
      for (const r of rows.slice(hi + 1)) {
        const m = String(r[cd]).match(/(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/);
        if (!m) continue;
        const type = wantedType(r[ct]);
        let km = n(g(r, c.km)) ?? 0;
        if (type === 'swim' && km > 20) km /= 1000;
        if (ctx.miles && type !== 'swim') km *= 1.609344;
        workout({
          at: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]),
          type,
          min: (secs(g(r, c.time)) ?? 0) / 60,
          km,
          kcal: n(g(r, c.cal)),
          hr: n(g(r, c.hr)),
          title: g(r, c.t),
          src: 'garmin',
        });
      }
      return;
    }
    const c = {
      steps: col(/steps|actual/),
      rhr: col(/resting/),
      score: col(/^(?!.*weeks).*score/),
      hrs: col(/^(sleep )?(duration|hours)|sleep \(h/),
      kg: col(/^weight/),
      im: col(/intensity min/),
    };
    for (const r of rows.slice(hi + 1)) {
      const d = anyDate(r[cd]) || (hi === 0 ? anyDate(r[0]) : '');
      if (!d) continue;
      field(d, 'steps', n(g(r, c.steps)), 'max');
      field(d, 'rhr', n(String(g(r, c.rhr) || '').replace(/\s*bpm/i, '')));
      field(d, 'im', n(g(r, c.im)));
      const w = String(g(r, c.kg) || '');
      field(d, 'kg', /lb/i.test(w) ? (n(w.replace(/[^\d.]/g, '')) ?? 0) * 0.45359 : n(w.replace(/[^\d.]/g, '')));
      const hm = String(g(r, c.hrs) || '').match(/(\d+)h\s*(\d+)?/i),
        hh = hm
          ? +hm[1] + (+hm[2] || 0) / 60
          : /:/.test(g(r, c.hrs) || '')
            ? (secs(g(r, c.hrs)) ?? 0) / 60
            : n(g(r, c.hrs));
      if (hh) {
        const s: Sleep & { hours: number } = { hours: hh };
        if (n(g(r, c.score))) s.score = n(g(r, c.score));
        sleep(d, s);
      }
    }
  }
  function xml(text: string) {
    const doc = new DOMParser().parseFromString(text, 'text/xml'),
      all = (e: Document | Element, t: string) => [...e.getElementsByTagNameNS('*', t)],
      v = (e: Element, t: string) => {
        const x = all(e, t)[0];
        return x ? x.textContent : null;
      };
    for (const a of all(doc, 'Activity')) {
      const laps = all(a, 'Lap');
      if (!laps.length) continue;
      const tot = (t: string) => laps.reduce((s, l) => s + (num(v(l, t)) || 0), 0);
      const hrs = laps
        .map((l) => {
          const h = all(l, 'AverageHeartRateBpm')[0];
          return h ? +(h.textContent ?? '').trim() : 0;
        })
        .filter(Boolean);
      workout({
        at: new Date(v(a, 'Id') || laps[0].getAttribute('StartTime') || ''),
        type: wantedType(a.getAttribute('Sport')),
        min: tot('TotalTimeSeconds') / 60,
        km: tot('DistanceMeters') / 1000,
        kcal: tot('Calories'),
        hr: avg(hrs),
        src: 'tcx',
      });
    }
    for (const tr of all(doc, 'trk')) {
      const p = all(tr, 'trkpt');
      if (p.length < 2) continue;
      const R = 6371,
        rad = (x: number) => (x * Math.PI) / 180;
      let km = 0;
      for (let i = 1; i < p.length; i++) {
        const [a, b, c, d] = [
          p[i - 1].getAttribute('lat'),
          p[i - 1].getAttribute('lon'),
          p[i].getAttribute('lat'),
          p[i].getAttribute('lon'),
        ].map((x) => rad(Number(x)));
        km +=
          2 *
          R *
          Math.asin(Math.sqrt(Math.sin((c - a) / 2) ** 2 + Math.cos(a) * Math.cos(c) * Math.sin((d - b) / 2) ** 2));
      }
      const t0 = new Date(v(p[0], 'time') || ''),
        t1 = new Date(v(p[p.length - 1], 'time') || ''),
        h = p.map((x) => num(v(x, 'hr')) || 0).filter(Boolean);
      if (isNaN(+t0)) continue;
      const min = (+t1 - +t0) / 6e4;
      let type = wantedType(v(tr, 'type') || v(tr, 'name'));
      if (type === 'sport') type = km / (min / 60) > 7.5 ? 'run' : 'walk';
      workout({ at: t0, type, min, km, hr: avg(h), title: v(tr, 'name'), src: 'gpx' });
    }
  }
  // oxlint-disable-next-line typescript/no-explicit-any -- the shape is Garmin's, and every field is checked before use
  function json(j: any) {
    // Garmin "Export your data" archive
    const list = Array.isArray(j) ? j : [j];
    for (const o of list) {
      for (const a of (o && o.summarizedActivitiesExport) || []) {
        const at = new Date(a.startTimeLocal);
        const u = new Date(
          at.getUTCFullYear(),
          at.getUTCMonth(),
          at.getUTCDate(),
          at.getUTCHours(),
          at.getUTCMinutes(),
        );
        workout({
          at: u,
          type: wantedType(a.activityType),
          min: a.duration / 6e4,
          km: (a.distance || 0) / 1e5,
          hr: a.avgHr,
          title: a.name,
          src: 'garmin',
        });
      }
      if (!o || !o.calendarDate) continue;
      const d =
        typeof o.calendarDate === 'string'
          ? o.calendarDate.slice(0, 10)
          : o.calendarDate.date
            ? String(o.calendarDate.date).slice(0, 10)
            : '';
      field(d, 'steps', o.totalSteps, 'max');
      field(d, 'rhr', o.restingHeartRate);
      field(d, 'im', (o.moderateIntensityMinutes || 0) + 2 * (o.vigorousIntensityMinutes || 0));
      const sl = ((o.deepSleepSeconds || 0) + (o.lightSleepSeconds || 0) + (o.remSleepSeconds || 0)) / 3600;
      if (sl) {
        const s: Sleep & { hours: number } = { hours: sl };
        if (o.sleepScores && o.sleepScores.overallScore) s.score = o.sleepScores.overallScore;
        sleep(d, s);
      }
    }
  }
  async function file(name: string, get: Get): Promise<void> {
    // get(kind) -> text | arraybuffer
    const l = name.toLowerCase();
    if (l.endsWith('.zip')) {
      const zip = await (await ctx.loadZip()).loadAsync(await get('arraybuffer'));
      for (const e of Object.values(zip.files))
        if (
          !e.dir &&
          /\.(csv|tcx|gpx|zip)$|(udsfile|sleepdata|summarizedactivities).*\.json$/i.test(e.name) &&
          !(
            /samsung/.test(e.name) &&
            !/exercise\.\d|pedometer_day_summary|step_daily_trend|\.sleep\.\d|health\.weight/.test(e.name)
          )
        )
          await file(e.name, (k) => (k === 'text' ? e.async('string') : e.async('arraybuffer')));
      return;
    }
    if (/\.(tcx|gpx)$/.test(l)) return xml((await get('text')) as string);
    if (l.endsWith('.json')) {
      try {
        json(JSON.parse((await get('text')) as string));
      } catch {}
      return;
    }
    if (l.endsWith('.csv') || l.endsWith('.txt')) {
      const rows = csv(((await get('text')) as string).replace(/^\uFEFF/, ''));
      if (rows.length < 2) return;
      if (/^com\.samsung/.test(rows[0][0])) samsung(name, rows);
      else table(rows);
      return;
    }
    unread.push(name);
  }
  return { days, seen, file };
}
export async function readWatchFiles(files: File[], ctx: ImportContext): Promise<ImportResult> {
  const unread: string[] = [];
  const r = reader(ctx, unread);
  for (const f of files) {
    try {
      await r.file(f.name, (k) => (k === 'text' ? f.text() : f.arrayBuffer()));
    } catch (e) {
      console.error(e);
      unread.push(f.name);
    }
  }
  return { days: r.days, seen: r.seen, unread };
}
// Drops watch workouts already typed in by hand (same activity, start within 20 minutes).
export function dropDuplicates(days: ImportedDays, have: Days): number {
  let skipped = 0;
  const mins = (s: string | undefined) => {
    const [a, b] = String(s || '')
      .split(':')
      .map(Number);
    return a * 60 + b;
  };
  for (const k in days)
    for (const [id, w] of Object.entries(days[k].workouts || {}))
      if (
        items(have[k]?.workouts).some(
          (h) => !h.src && h.type === w.type && h.start && Math.abs(mins(h.start) - mins(w.start)) <= 20,
        )
      ) {
        delete days[k].workouts![id];
        skipped++;
      }
  return skipped;
}
