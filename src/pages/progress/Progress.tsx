import { type ReactNode, useMemo, useState } from 'react';
import { useRemember, useRemembered } from '../../app/memory';
import { usePerson } from '../../app/portal';
import { go } from '../../app/router';
import { useUi } from '../../app/ui';
import { Chart, type ChartConfig, type ChartPoint } from '../../components/Chart';
import { Segmented } from '../../components/ui';
import {
  type Activity,
  activity,
  addDays,
  avg,
  type Day,
  type DayStats,
  dayStats,
  diff,
  type ISODate,
  items,
  num,
  pad,
  records,
  series,
  sorted,
  sum,
  today,
  weekStart,
} from '../../domain';
import { dateText, hoursMinutes, nf, niceDate, shortDate } from '../../lib/format';
import { QUALITY } from '../../lib/options';
import { BodyFigure } from './BodyFigure';
import { TreeMap, Waffle } from './Shares';

type Range = '7' | '30' | '90' | '365';
const RANGES: [Range, string][] = [
  ['7', 'Week'],
  ['30', 'Month'],
  ['90', '3 months'],
  ['365', 'Year'],
];

type KeyItem = [color: string, label: string, ring?: boolean];
interface FigureProps {
  title: string;
  /** Null when there is too little to draw. */
  config: ChartConfig | null;
  summary?: ReactNode;
  legend?: KeyItem[];
  numbers: boolean;
  wide?: boolean;
}
function Figure({ title, config, summary, legend, numbers, wide }: FigureProps) {
  return (
    <figure className={`card ${wide ? 'wide' : ''}`}>
      <figcaption>
        <b>{title}</b>
        <span className="sm">{config && summary}</span>
      </figcaption>
      {config && legend && (
        <div className="key">
          {legend.map(([color, label, ring]) => (
            <span key={label}>
              <i style={ring ? { boxShadow: `inset 0 0 0 2px ${color}` } : { background: color }} />
              {label}
            </span>
          ))}
        </div>
      )}
      {config ? (
        <>
          <Chart config={config} />
          {numbers && <NumberTable config={config} />}
        </>
      ) : (
        <p className="sm">Not enough data in this period.</p>
      )}
    </figure>
  );
}
/** The same data as a table, for anyone who would rather read it. */
function NumberTable({ config: c }: { config: ChartConfig }) {
  const names = c.kind === 'range' || c.kind === 'donut' ? c.names : ['Value'];
  const rows =
    c.kind === 'range' || c.kind === 'donut'
      ? c.pts.map((p) => ({ x: p.x, values: p.ys ?? [] }))
      : c.pts.map((p) => ({ x: p.x, values: p.y == null ? [] : [p.y] }));
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>{c.pts[0].tip ? 'Week of' : 'Date'}</th>
            {names.map((n) => (
              <th key={n}>{n}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((r) => r.values.length)
            .map((r) => (
              <tr key={r.x}>
                <td>{shortDate(r.x)}</td>
                {r.values.map((v, i) => (
                  <td key={names[i]}>{c.fmt(v)}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

/** Bed and wake times as minutes after noon, so a night reads as one unbroken span. */
const afterNoon = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return (h * 60 + m + 720) % 1440;
};
const timeOfDay = (minutes: number) => {
  const x = (Math.round(minutes) + 720) % 1440;
  return pad(Math.floor(x / 60)) + ':' + pad(x % 60);
};
function nightOf(d: Day | undefined): [number, number] | null {
  if (!d?.sleep?.bed || !d.sleep.wake) return null;
  const night: [number, number] = [afterNoon(d.sleep.bed), afterNoon(d.sleep.wake)];
  return night[1] > night[0] ? night : null;
}
const kcalText = (v: number | null) => nf(v) + ' kcal';

export default function Progress() {
  const { me, days, targets: T, readOnly } = usePerson();
  const [range, setRange] = useRemembered<Range>('range', '30');
  const [numbers, setNumbers] = useRemembered('chart-numbers', false);
  const remember = useRemember();
  const R = +range;
  const t = today();
  const from = addDays(t, 1 - R);
  const best = useMemo(() => records(days, T), [days, T]);

  // Three months and longer are drawn as one point a week, from the first logged day.
  const weekly = R > 31;
  const seen = Math.max(7, Math.min(R, diff(sorted(days)[0] || t, t) + 1));
  const shown = weekly ? Math.max(28, seen) : R;
  const dates = [...Array(shown)].map((_, i) => addDays(t, i + 1 - shown));
  const stats = Object.fromEntries(dates.map((k) => [k, dayStats(days[k], T)]));

  type Read = (s: DayStats) => number | null | undefined | false;
  const mean = (ks: ISODate[], f: Read): number | null => {
    const v = ks.map((k) => f(stats[k])).filter((x): x is number => !!x && x > 0);
    return v.length ? avg(v) : null;
  };
  const byWeek = <P extends object>(f: (ks: ISODate[]) => P) => {
    const weeks: Record<string, ISODate[]> = {};
    for (const k of dates) (weeks[weekStart(k)] ??= []).push(k);
    return Object.entries(weeks).map(([w, ks]) => ({ x: w, tip: 'Week of ' + shortDate(w), ...f(ks) }));
  };
  const label = (k: ISODate) => (R === 7 ? dateText(k, { weekday: 'short' }) : undefined);
  const points = (f: Read): ChartPoint[] =>
    weekly
      ? byWeek((ks) => ({ y: mean(ks, f) }))
      : dates.map((k) => ({ x: k, y: f(stats[k]) || null, label: label(k) }));
  const any = (pts: ChartPoint[]) => pts.some((q) => q.y);

  // ---- body ----
  const lineFigure = (
    title: string,
    unit: string,
    f: (d: Day) => number | null,
    target?: number | null,
    wide?: boolean,
  ) => {
    const pts = series(days, f, from, t);
    const fmt = (v: number) => `${nf(v, 1)} ${unit}`;
    const change = pts.length ? pts[pts.length - 1].y - pts[0].y : 0;
    const arrow = change > 0 ? '▲' : change < 0 ? '▼' : '';
    return (
      <Figure
        title={title}
        wide={wide}
        numbers={numbers}
        config={pts.length > 1 ? { kind: 'line', title, pts, target, fmt } : null}
        summary={
          pts.length > 1 &&
          `${fmt(pts[pts.length - 1].y)}, ${arrow} ${nf(Math.abs(change), 1)}${target ? `, target ${fmt(target)}` : ''}`
        }
      />
    );
  };

  // ---- activity ----
  const intensity = dates.map((k) => ({ x: k, y: stats[k].im }));
  const steps = points((s) => s.steps);

  // ---- food. Today is still being logged, so it only counts when there is nothing else to show. ----
  const finished = (ks: ISODate[]) => ks.filter((k) => k !== t);
  const eaten: Read = (s) => !s.fast && s.food.kcal;
  const kcalMean = mean(finished(dates), eaten) ?? mean(dates, eaten) ?? mean(dates, (s) => s.food.kcal);
  const allKcal = weekly ? byWeek((ks) => ({ y: mean(finished(ks), eaten) })) : points(eaten);
  const logged = allKcal.filter((q) => q.y);
  const kcal = logged.filter((q) => weekly || q.x !== t || logged.length === 1);
  const onTarget = (v: number) => !T.kcal || Math.abs(v / T.kcal - 1) <= 0.1;
  const hits = kcal.filter((q) => onTarget(q.y!)).length;

  const macros: ((s: DayStats) => number)[] = [(s) => s.food.p * 4, (s) => s.food.c * 4, (s) => s.food.f * 9];
  const macroPoints = weekly
    ? byWeek((ks) => ({ ys: macros.map((f) => mean(ks, f) || 0) }))
    : dates.map((k) => ({ x: k, ys: macros.map((f) => f(stats[k])) }));
  const macroTotals = macros.map((f) => sum(dates.map((k) => f(stats[k]))));

  // ---- sleep ----
  const hours = mean(dates, (s) => s.sleep?.h);
  const nights = dates.filter((k) => stats[k].sleep).length;
  const timed = dates.filter((k) => nightOf(days[k])).length;
  const spans = weekly
    ? byWeek((ks) => {
        const v = ks.map((k) => nightOf(days[k])).filter((x) => x != null);
        return { ys: v.length ? [avg(v.map((x) => x[0])), avg(v.map((x) => x[1]))] : null };
      })
    : dates.map((k) => ({ x: k, ys: nightOf(days[k]), label: label(k) }));
  let sleep: ChartConfig | null = null;
  if (timed && timed >= nights / 2)
    sleep = { kind: 'range', title: 'Sleep', pts: spans, names: ['Asleep', 'Awake'], fmt: timeOfDay };
  else if (nights)
    sleep = {
      kind: 'area',
      title: 'Sleep',
      pts: points((s) => s.sleep?.h),
      target: T.sleep,
      fmt: (v) => nf(v, 1) + ' h',
    };

  // ---- shares ----
  const minutes: Record<Activity['id'], number> = {};
  const quality: Record<string, number> = { h: 0, o: 0, p: 0 };
  for (const k of dates) {
    for (const w of items(days[k]?.workouts)) minutes[w.type] = (minutes[w.type] || 0) + (w.min || 0);
    for (const m of items(days[k]?.meals)) quality[m.q] = (quality[m.q] || 0) + (+m.kcal || 0);
  }
  const byType = Object.entries(minutes).sort((a, b) => b[1] - a[1]);
  const other = sum(byType.slice(5).map((x) => x[1]));
  const activities = byType.slice(0, 5).map(([type, v]): [string, number] => [activity(type).name, v]);
  if (other) activities.push(['Other', other]);
  activities.sort((a, b) => b[1] - a[1]);

  return (
    <>
      <div className="head">
        <h1>Progress</h1>
        <div className="end">
          <Segmented options={RANGES} value={range} onChange={setRange} />
        </div>
      </div>
      <div className="g3">
        {lineFigure('Weight', 'kg', (d) => num(d.kg), T.minor ? null : num(me.targetWeight), true)}
        <Figure
          title="Intensity"
          numbers={numbers}
          summary={`${nf((sum(intensity.map((q) => q.y)) / seen) * 7)} min a week, target ${T.week}`}
          config={
            any(intensity) ? { kind: 'heat', title: 'Intensity', pts: intensity, fmt: (v) => nf(v) + ' min' } : null
          }
          legend={[
            ['var(--h1)', 'Under 30 min'],
            ['var(--h2)', '30+'],
            ['var(--h3)', '60+'],
          ]}
        />
        <Figure
          title="Steps"
          numbers={numbers}
          summary={`Average ${nf(mean(dates, (s) => s.steps))}, target ${nf(T.steps)}`}
          config={
            any(steps)
              ? { kind: 'area', title: 'Steps', color: 'var(--s3)', pts: steps, target: T.steps, fmt: (v) => nf(v) }
              : null
          }
        />
      </div>
      <h2 className="sec">Fuel and recovery</h2>
      <div className="g3">
        <Figure
          title="Calories"
          numbers={numbers}
          summary={`Average ${kcalText(kcalMean)}`}
          config={
            kcal.length
              ? {
                  kind: 'dots',
                  title: 'Calories',
                  pts: kcal,
                  band: T.kcal ? [T.kcal * 0.9, T.kcal * 1.1] : undefined,
                  ok: onTarget,
                  fmt: kcalText,
                }
              : null
          }
          legend={
            T.kcal
              ? [
                  ['var(--ink)', `On target, ${hits} of ${kcal.length} ${weekly ? 'weeks' : 'days'}`],
                  ['var(--hot)', 'Outside', true],
                  ['var(--track)', `Within 10% of ${nf(T.kcal)}`],
                ]
              : undefined
          }
        />
        <Figure
          title="Source of calories"
          numbers={numbers}
          config={
            sum(macroTotals)
              ? {
                  kind: 'donut',
                  title: 'Source of calories',
                  pts: macroPoints.filter((q) => sum(q.ys)),
                  parts: macroTotals,
                  names: ['Protein', 'Carbs', 'Fat'],
                  colors: ['var(--s1)', 'var(--s2)', 'var(--s3)'],
                  middle: [nf(kcalMean), 'kcal a day'],
                  fmt: kcalText,
                }
              : null
          }
        />
        <Figure
          title="Sleep"
          numbers={numbers}
          summary={hours && `Average ${hoursMinutes(hours)}, target ${T.sleep} h`}
          config={sleep}
        />
        {lineFigure('Waist size', 'cm', (d) => num(d.body?.waist))}
      </div>
      <div>
        <button type="button" aria-pressed={numbers} onClick={() => setNumbers(!numbers)}>
          {numbers ? 'Hide' : 'Show'} chart numbers
        </button>
      </div>
      <h2 className="sec">Breakdown</h2>
      <div className="cols eq">
        <div className="card stk">
          <h3>Time by activity</h3>
          {activities.length ? <TreeMap shares={activities} /> : <p className="sm">No workouts in this period.</p>}
        </div>
        <div className="card stk">
          <h3>Food quality</h3>
          {sum(Object.values(quality)) ? (
            <Waffle shares={QUALITY.map(([k, name]) => [name, quality[k]])} />
          ) : (
            <p className="sm">No food logged in this period.</p>
          )}
        </div>
      </div>
      <h2 className="sec">Personal records</h2>
      <div className="card">
        {best.length ? (
          <div className="recs">
            {best.map((r) => (
              <div key={r.label}>
                <small>{r.label}</small>
                <b>{r.value}</b>
                <small>{niceDate(r.date)}</small>
              </div>
            ))}
          </div>
        ) : (
          <p className="sm">Your bests appear here as you log.</p>
        )}
      </div>
      <div className="act sb sec">
        <h2>Measurements</h2>
        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              remember('open-body', true);
              remember('date', null);
              go('log-body');
            }}
          >
            Update
          </button>
        )}
      </div>
      <BodyFigure days={days} height={me.height} />
      <ReportCard from={from} />
    </>
  );
}

function ReportCard({ from }: { from: ISODate }) {
  const { me, days, goals, targets } = usePerson();
  const { toast } = useUi();
  const [busy, setBusy] = useState<'xlsx' | 'pdf' | null>(null);
  async function make(kind: 'xlsx' | 'pdf') {
    setBusy(kind);
    try {
      const { download, excelReport, pdfReport } = await import('../../lib/report');
      const blob = await (kind === 'xlsx' ? excelReport : pdfReport)({ profile: me, days, goals, targets, from });
      download(`${me.name.replace(/[^\w-]+/g, '-')}-fitness-${today()}.${kind}`, blob);
    } catch (e) {
      console.error(e);
      toast('Could not make the file. Check your connection and try again.');
    }
    setBusy(null);
  }
  return (
    <div className="card act sb sec">
      <div>
        <h2>Download report</h2>
        <small>For the period chosen at the top</small>
      </div>
      <div className="act">
        <button type="button" className="pri" disabled={!!busy} onClick={() => make('xlsx')}>
          {busy === 'xlsx' ? 'Preparing…' : 'Excel'}
        </button>
        <button type="button" disabled={!!busy} onClick={() => make('pdf')}>
          {busy === 'pdf' ? 'Preparing…' : 'PDF'}
        </button>
      </div>
    </div>
  );
}
