import { type PointerEvent, type ReactNode, type SVGProps, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addDays, diff, type ISODate, parse, sum, weekStart } from '../domain';
import { dateText, shortDate } from '../lib/format';

export interface ChartPoint {
  x: ISODate;
  y?: number | null;
  /** Shown under the point instead of its date. */
  label?: string;
  /** Shown in the tooltip instead of its date. */
  tip?: string;
}
export interface RangePoint extends ChartPoint {
  /** Bed and wake, or one number per part. */
  ys: number[] | null;
}
type Format = (v: number) => string;
interface Base {
  title: string;
  fmt: Format;
}
interface Axis extends Base {
  target?: number | null;
}
export interface LineChart extends Axis {
  kind: 'line';
  pts: ChartPoint[];
  /** A straight dashed line to compare against, such as the way to a target weight. */
  path?: { x: ISODate; y: number }[];
  pathAt?: (x: ISODate) => number;
}
export interface AreaChart extends Axis {
  kind: 'area';
  pts: ChartPoint[];
  color?: string;
}
export interface DotsChart extends Axis {
  kind: 'dots';
  pts: ChartPoint[];
  band?: [number, number];
  ok: (v: number) => boolean;
}
export interface RangeChart extends Axis {
  kind: 'range';
  pts: RangePoint[];
  names: string[];
}
export interface HeatChart extends Base {
  kind: 'heat';
  pts: ChartPoint[];
}
export interface DonutChart extends Base {
  kind: 'donut';
  /** The rows behind the parts, for the table of numbers. */
  pts: RangePoint[];
  parts: number[];
  names: string[];
  colors: string[];
  middle: [string, string];
}
type AxisChart = LineChart | AreaChart | DotsChart | RangeChart;
export type ChartConfig = AxisChart | HeatChart | DonutChart;

interface TipState {
  x: number;
  y: number;
  text: string;
}
type SetTip = (t: TipState | null) => void;

/** Follows the pointer and stays on the screen. */
function Tip({ x, y, text }: TipState) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.left = Math.min(innerWidth - el.offsetWidth - 8, x + 12) + 'px';
    el.style.top = Math.max(8, y - el.offsetHeight - 10) + 'px';
  });
  return createPortal(
    <div id="tip" ref={ref}>
      {text}
    </div>,
    document.body,
  );
}
const hover = (setTip: SetTip, text: string) => ({
  onPointerMove: (e: PointerEvent) => setTip({ x: e.clientX, y: e.clientY, text }),
  onPointerLeave: () => setTip(null),
});

/** An SVG drawn at its real width, so text and lines keep their size on every screen. */
export function Chart({ config, className = 'plot' }: { config: ChartConfig; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setSize([el.clientWidth, el.clientHeight]);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  let drawing: ReactNode = null;
  if (size?.[0] && config.pts.length) {
    const [w, h] = size;
    if (config.kind === 'heat') drawing = <Heat c={config} w={w} h={h} setTip={setTip} />;
    else if (config.kind === 'donut') drawing = <Donut c={config} w={w} h={h} setTip={setTip} />;
    else drawing = <AxisPlot c={config} w={w} h={h} setTip={setTip} />;
  }
  return (
    <div className={className} ref={ref}>
      {drawing}
      {tip && <Tip {...tip} />}
    </div>
  );
}

const Svg = ({ w, h, title, ...rest }: { w: number; h: number; title: string } & SVGProps<SVGSVGElement>) => (
  <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={title} {...rest} />
);

/** About n round numbers between lo and hi. */
function ticks(lo: number, hi: number, n = 3): number[] {
  const range = hi - lo || 1;
  const p = 10 ** Math.floor(Math.log10(range / n));
  const m = range / n / p;
  const step = (m > 5 ? 10 : m > 2 ? 5 : m > 1 ? 2 : 1) * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}
type XY = [number, number];
const pathOf = (pts: XY[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
/** Splits a list where values are missing, so a gap in the log is a gap in the line. */
function unbroken<T>(xs: (T | null)[]): T[][] {
  const out: T[][] = [];
  let run: T[] | null = null;
  for (const x of xs) {
    if (x == null) run = null;
    else {
      if (!run) out.push((run = []));
      run.push(x);
    }
  }
  return out;
}

const LEFT = 44;
const RIGHT = 10;
const TOP = 12;
const BOTTOM = 26;

function AxisPlot({ c, w, h, setTip }: { c: AxisChart; w: number; h: number; setTip: SetTip }) {
  const [at, setAt] = useState<number | null>(null);
  const pts = c.pts;
  const n = pts.length;
  const path = c.kind === 'line' ? c.path : undefined;
  const band = c.kind === 'dots' ? c.band : undefined;
  const values = [
    ...(c.kind === 'range' ? c.pts.flatMap((p) => p.ys ?? []) : pts.map((p) => p.y)),
    ...(band ?? []),
    ...(c.target ? [c.target] : []),
    ...(path ?? []).map((q) => q.y),
  ].filter((v) => v != null);

  let lo = 0;
  let hi = Math.max(...values);
  if (c.kind === 'area') hi = hi * 1.08 || 1;
  else {
    lo = Math.min(...values);
    const pad = Math.max((hi - lo) * 0.15, 0.5);
    lo -= pad;
    hi += pad;
  }

  const ends = [pts[0].x, pts[n - 1].x, ...(path ?? []).map((q) => q.x)].sort();
  const [x0, x1] = [ends[0], ends[ends.length - 1]];
  const [t0, t1] = [+parse(x0), +parse(x1)];
  const inner = w - LEFT - RIGHT;
  const byDate = (x: ISODate) => LEFT + (t1 - t0 ? (+parse(x) - t0) / (t1 - t0) : 0.5) * inner;
  const X = (i: number) => (c.kind === 'line' ? byDate(pts[i].x) : LEFT + ((i + 0.5) * inner) / n);
  const Y = (v: number) => {
    const share = (v - lo) / (hi - lo);
    return TOP + (c.kind === 'range' ? share : 1 - share) * (h - TOP - BOTTOM);
  };
  const grid =
    c.kind === 'range' ? [...Array(12)].map((_, i) => i * 120).filter((v) => v >= lo && v <= hi) : ticks(lo, hi);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - LEFT) / 80))));

  const describe = (p: ChartPoint) => {
    if (c.kind === 'range') {
      const ys = (p as RangePoint).ys;
      return ys
        ? ys.map((v, k) => `${c.names[k]} ${c.fmt(v)}`).join('\n') + `\n${((ys[1] - ys[0]) / 60).toFixed(1)} h`
        : 'Nothing logged';
    }
    if (p.y == null) return 'Nothing logged';
    return c.fmt(p.y) + (c.kind === 'line' && c.pathAt ? '\nPath ' + c.fmt(c.pathAt(p.x)) : '');
  };

  return (
    <Svg
      w={w}
      h={h}
      title={c.title}
      onPointerMove={(e) => {
        const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
        let best = 0;
        for (let i = 1; i < n; i++) if (Math.abs(X(i) - x) < Math.abs(X(best) - x)) best = i;
        const p = pts[best];
        setAt(best);
        setTip({ x: e.clientX, y: e.clientY, text: (p.tip || shortDate(p.x)) + '\n' + describe(p) });
      }}
      onPointerLeave={() => {
        setAt(null);
        setTip(null);
      }}
    >
      {band && (
        <rect x={LEFT} y={Y(band[1])} width={inner} height={Y(band[0]) - Y(band[1])} rx={4} fill="var(--track)" />
      )}
      {grid.map((v) => (
        <g key={v}>
          <line x1={LEFT} x2={w - RIGHT} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />
          <text x={LEFT - 8} y={Y(v) + 4} textAnchor="end">
            {c.kind === 'range' ? c.fmt(v) : v >= 10000 ? v / 1000 + 'k' : v.toLocaleString('en-IN')}
          </text>
        </g>
      ))}
      {c.kind === 'line' ? (
        <>
          <text x={LEFT} y={h - 6}>
            {shortDate(x0)}
          </text>
          {x1 !== x0 && (
            <text x={w - RIGHT} y={h - 6} textAnchor="end">
              {shortDate(x1)}
            </text>
          )}
        </>
      ) : (
        pts.map(
          (p, i) =>
            (n - 1 - i) % every === 0 && (
              <text key={p.x} x={Math.min(X(i), w - 22)} y={h - 6} textAnchor="middle">
                {p.label || shortDate(p.x)}
              </text>
            ),
        )
      )}
      {path && (
        <path
          d={pathOf(path.map((q) => [byDate(q.x), Y(q.y)]))}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={2}
          strokeDasharray="6 5"
        />
      )}
      {c.kind === 'line' && <LineMarks pts={pts.map((p, i) => [X(i), Y(p.y!)])} />}
      {c.kind === 'area' && (
        <AreaMarks
          runs={unbroken(pts.map((p, i): XY | null => (p.y == null ? null : [X(i), Y(p.y)])))}
          base={Y(0)}
          color={c.color || 'var(--hot)'}
        />
      )}
      {c.kind === 'dots' &&
        pts.map((p, i) => {
          if (p.y == null) return null;
          const ok = c.ok(p.y);
          return (
            <circle
              key={p.x}
              cx={X(i)}
              cy={Y(p.y)}
              r={ok ? 5 : 4}
              fill={ok ? 'var(--ink)' : 'var(--card)'}
              stroke={ok ? 'var(--card)' : 'var(--hot)'}
              strokeWidth={ok ? 1 : 2}
            />
          );
        })}
      {c.kind === 'range' && (
        <RangeMarks
          spans={c.pts.map((p, i) => (p.ys ? [X(i), Y(p.ys[0]), Y(p.ys[1])] : null))}
          thick={Math.max(3, Math.min(10, (inner / n) * 0.45))}
        />
      )}
      {!!c.target && (
        <line
          x1={LEFT}
          x2={w - RIGHT}
          y1={Y(c.target)}
          y2={Y(c.target)}
          stroke="var(--ink)"
          strokeDasharray="5 4"
          strokeWidth={1.5}
        />
      )}
      {at != null && at < n && <line x1={X(at)} x2={X(at)} y1={TOP} y2={h - BOTTOM} stroke="var(--mute)" />}
    </Svg>
  );
}

function LineMarks({ pts }: { pts: XY[] }) {
  const [x, y] = pts[pts.length - 1];
  return (
    <>
      <path d={pathOf(pts)} fill="none" stroke="var(--hot)" strokeWidth={2} strokeLinejoin="round" />
      <circle cx={x} cy={y} r={5} fill="var(--hot)" stroke="var(--bg)" strokeWidth={2} />
    </>
  );
}
const AreaMarks = ({ runs, base, color }: { runs: XY[][]; base: number; color: string }) =>
  runs.map((r) => {
    const d = pathOf(r);
    if (r.length < 2) return <circle key={d} cx={r[0][0]} cy={r[0][1]} r={4} fill={color} />;
    return (
      <g key={d}>
        <path d={`${d}L${r[r.length - 1][0]} ${base}L${r[0][0]} ${base}Z`} fill={color} fillOpacity={0.14} />
        <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
      </g>
    );
  });

type Span = [x: number, from: number, to: number];
/** A bar for each night, or a band when there are too many to tell apart. */
function RangeMarks({ spans, thick }: { spans: (Span | null)[]; thick: number }) {
  const bar = ([x, a, b]: Span, width: number, trim = 0) => (
    <line
      key={x}
      x1={x}
      x2={x}
      y1={a + trim}
      y2={b - trim}
      stroke="var(--ink)"
      strokeWidth={width}
      strokeLinecap="round"
    />
  );
  if (spans.length <= 7) return spans.map((s) => s && bar(s, thick, thick / 2));
  return unbroken(spans).map((run) => {
    if (run.length < 2) return bar(run[0], 3);
    const top = pathOf(run.map(([x, a]) => [x, a]));
    const bottom = pathOf(run.map(([x, , b]) => [x, b]));
    const back = [...run].reverse().map(([x, , b]) => `L${x.toFixed(1)} ${b.toFixed(1)}`);
    return (
      <g key={top}>
        <path d={top + back.join('') + 'Z'} fill="var(--ink)" fillOpacity={0.1} />
        <path d={top} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" />
        <path d={bottom} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" />
      </g>
    );
  });
}

/** Days as squares. Up to a month reads like a calendar; longer periods run left to right, one column a week. */
function Heat({ c, w: W, h: H, setTip }: { c: HeatChart; w: number; h: number; setTip: SetTip }) {
  const n = c.pts.length;
  const first = c.pts[0].x;
  const oneWeek = n <= 7;
  const calendar = n <= 31;
  const start = oneWeek ? first : weekStart(first);
  const weeks = oneWeek ? 1 : Math.floor(diff(start, c.pts[n - 1].x) / 7) + 1;
  const left = oneWeek ? 0 : calendar ? 52 : 30;
  const top = calendar ? 22 : 0;
  const gap = n > 200 ? 2 : 4;
  const [cols, rows] = calendar ? [7, weeks] : [weeks, 7];
  const w = (W - left + gap) / cols - gap;
  const h = Math.min(oneWeek ? 130 : 99, (H - top - (calendar ? 0 : 22) + gap) / rows - gap);
  const colX = (i: number) => left + i * (w + gap);
  const rowY = (i: number) => top + i * (h + gap);

  const months: { x: number; name: string }[] = [];
  if (!calendar)
    for (let i = 0; i < weeks; i++) {
      const k = addDays(start, i * 7);
      const clear = !months.length || colX(i) > months[months.length - 1].x + 34;
      if (parse(k).getDate() <= 7 && clear && colX(i) < W - 26)
        months.push({ x: colX(i), name: dateText(k, { month: 'short' }) });
    }

  return (
    <Svg w={W} h={H} title={c.title}>
      {[...Array(7)].map((_, i) => {
        const name = dateText(addDays(start, i), { weekday: calendar ? 'short' : 'narrow' });
        if (calendar)
          return (
            <text key={i} x={colX(i) + w / 2} y={13} textAnchor="middle">
              {name}
            </text>
          );
        return (
          i % 2 === 0 && (
            <text key={i} x={0} y={rowY(i) + h / 2 + 5}>
              {name}
            </text>
          )
        );
      })}
      {calendar &&
        !oneWeek &&
        [...Array(weeks)].map((_, i) => (
          <text key={'w' + i} x={0} y={rowY(i) + h / 2 + 5}>
            {shortDate(addDays(start, i * 7))}
          </text>
        ))}
      {months.map((m) => (
        <text key={'m' + m.x} x={m.x} y={H - 5}>
          {m.name}
        </text>
      ))}
      {c.pts.map((p) => {
        const i = diff(start, p.x);
        const [across, down] = calendar ? [i % 7, Math.floor(i / 7)] : [Math.floor(i / 7), i % 7];
        const v = p.y || 0;
        return (
          <g key={p.x}>
            <rect
              x={colX(across)}
              y={rowY(down)}
              width={w}
              height={h}
              rx={Math.min(6, w / 4)}
              fill={v >= 60 ? 'var(--h3)' : v >= 30 ? 'var(--h2)' : v > 0 ? 'var(--h1)' : 'var(--track)'}
              {...hover(setTip, shortDate(p.x) + '\n' + c.fmt(v))}
            />
            {oneWeek && (
              <text
                className="big"
                x={colX(across) + w / 2}
                y={rowY(down) + h / 2 + 8}
                textAnchor="middle"
                pointerEvents="none"
                style={v >= 60 ? { fill: 'light-dark(#fff,#111214)' } : undefined}
              >
                {Math.round(v)}
              </text>
            )}
          </g>
        );
      })}
    </Svg>
  );
}

function Donut({ c, w: W, h: H, setTip }: { c: DonutChart; w: number; h: number; setTip: SetTip }) {
  const all = sum(c.parts);
  const outer = Math.min(H / 2 - 4, W * 0.24);
  const cx = outer + 6;
  const cy = H / 2;
  const thick = outer * 0.3;
  const r = outer - thick / 2;
  const length = 2 * Math.PI * r;
  const labelX = cx + outer + Math.min(48, W * 0.08);
  return (
    <Svg w={W} h={H} title={c.title}>
      {c.parts.map((v, i) => {
        const share = v / all;
        const before = sum(c.parts.slice(0, i)) / all;
        const percent = Math.round(share * 100) + '%';
        const y = cy + (i - 1) * 54;
        return (
          <g key={c.names[i]}>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={c.colors[i]}
              strokeWidth={thick}
              strokeDasharray={`${Math.max(0, share * length - 3)} ${length}`}
              strokeDashoffset={-before * length}
              transform={`rotate(-90 ${cx} ${cy})`}
              {...hover(setTip, `${c.names[i]}\n${percent}`)}
            />
            <circle cx={labelX + 5} cy={y + 11} r={5} fill={c.colors[i]} />
            <text x={labelX + 18} y={y + 16}>
              {c.names[i]}
            </text>
            <text className="big" x={labelX + 18} y={y - 4}>
              {percent}
            </text>
          </g>
        );
      })}
      <text className="big" x={cx} y={cy + 4} textAnchor="middle">
        {c.middle[0]}
      </text>
      <text x={cx} y={cy + 20} textAnchor="middle">
        {c.middle[1]}
      </text>
    </Svg>
  );
}
