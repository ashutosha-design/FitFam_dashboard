import type { ReactNode } from 'react';
import { go, type Route } from '../app/router';
import { usePerson } from '../app/portal';
import { useUi } from '../app/ui';
import { Icon, type IconName } from '../components/Icon';
import { ScoreDialog } from '../dialogs/ScoreDialog';
import {
  addDays,
  advice,
  dayStats,
  fitness,
  health,
  isActive,
  latest,
  month,
  num,
  RANKS,
  records,
  series,
  type Sleep,
  sleepOf,
  streak,
  sum,
  today,
  weightPath,
  weightTrend,
} from '../domain';
import { dateText, daysN, firstName, hoursMinutes, nf, plural, shortDate } from '../lib/format';
import { dailyLine, streakLine } from '../lib/lines';

const QUICK: [IconName & ('workout' | 'food' | 'body' | 'sleep'), string][] = [
  ['workout', 'Workout'],
  ['food', 'Food'],
  ['body', 'Weight'],
  ['sleep', 'Sleep'],
];

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const { me, days, goals, targets: T } = usePerson();
  const t = today();
  const run = streak(days);
  const tips = advice(me, days, T);
  return (
    <>
      <div className="hello">
        <div>
          <h1>
            {greeting()}, {firstName(me.name)}
          </h1>
          <p className="line">{dailyLine(days[t], run)}</p>
        </div>
        <time className="today" dateTime={t}>
          <span>{dateText(t, { weekday: 'long' })}</span>
          <b>{shortDate(t)}</b>
        </time>
      </div>
      <div className="quick">
        {QUICK.map(([k, label]) => (
          <button key={k} type="button" onClick={() => go(`log-${k}`)}>
            <Icon name={k} />
            {label}
          </button>
        ))}
      </div>
      <Performance />
      <div className="cols eq top2">
        <ScoreCard score={health(me, days, goals, T)} />
        <MonthCard progress={month(days, T)} />
      </div>
      <div className="dash">
        <WeightTile />
        <SleepTile />
        <StreakTile run={run} />
      </div>
      <div className="card">
        <h2>Suggested next</h2>
        <ul className="rows next">
          {tips.map((a, i) => (
            <li key={a.title}>
              <div className="t">
                <b>{a.title}</b>
                {i === 0 && <small>{a.text}</small>}
              </div>
              <button type="button" onClick={() => go(a.go as Route)}>
                {a.go === 'progress' ? 'View' : a.go === 'goals' ? 'Start' : 'Log'}
              </button>
            </li>
          ))}
          {!tips.length && <li>You are on track today.</li>}
        </ul>
      </div>
    </>
  );
}

/** Three measures, each with today's figure, progress to target and the last seven days. */
function Performance() {
  const { days, targets: T } = usePerson();
  const t = today();
  const week = [...Array(7)].map((_, i) => addDays(t, i - 6));
  const on = (k: string) => dayStats(days[k], T);
  const now = on(t);
  const lastSeven = (k: string) => sum([...Array(7)].map((_, i) => on(addDays(k, -i)).im));
  return (
    <div className="panel">
      <Measure
        name="Activity"
        color="var(--s1)"
        unit=" min"
        value={now.min}
        aim={30}
        week={week.map((k) => on(k).min)}
      />
      <Measure
        name="Intensity, 7 days"
        color="var(--s2)"
        unit=" min"
        value={fitness(days, T).im}
        aim={T.week}
        week={week.map(lastSeven)}
      />
      <Measure
        name="Steps"
        color="var(--s3)"
        unit=""
        value={now.steps || 0}
        aim={T.steps}
        week={week.map((k) => on(k).steps || 0)}
      />
    </div>
  );
}

interface MeasureProps {
  name: string;
  color: string;
  unit: string;
  value: number;
  aim: number;
  week: number[];
}
function Measure({ name, color, unit, value, aim, week }: MeasureProps) {
  const t = today();
  const top = Math.max(aim, ...week) * 1.12 || 1;
  const y = (v: number) => 60 - (v / top) * 56;
  const x = (i: number) => ((i + 0.5) / 7) * 280;
  const line = week.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return (
    <section style={{ '--c': color } as React.CSSProperties}>
      <h2>
        <i />
        {name}
      </h2>
      <p className="fig">
        <b>{nf(value)}</b>
        <span>
          {value >= aim ? 'Target met' : `${nf(aim - value)} to go`} <br />
          of {nf(aim)}
          {unit}
        </span>
      </p>
      <div className="track" role="img" aria-label={`${Math.round((value / aim) * 100)}% of target`}>
        <i style={{ width: `${Math.min(1, value / aim) * 100}%` }} />
      </div>
      <div className="wave" role="img" aria-label={`Last 7 days: ${week.map((v) => nf(v)).join(', ')}`}>
        <svg viewBox="0 0 280 60" preserveAspectRatio="none" aria-hidden="true">
          <path d={`${line}L${x(6)} 60L${x(0)} 60Z`} fill="var(--c)" fillOpacity=".12" />
          <path
            d={`M0 ${y(aim).toFixed(1)}H280`}
            stroke="var(--mute)"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            fill="none"
            stroke="var(--c)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <i style={{ left: `${(6.5 / 7) * 100}%`, top: `${(y(week[6]) / 60) * 100}%` }} />
      </div>
      <div className="wd" aria-hidden="true">
        {week.map((_, i) => (
          <span key={i} className={i === 6 ? 'on' : ''}>
            {dateText(addDays(t, i - 6), { weekday: 'narrow' })}
          </span>
        ))}
      </div>
    </section>
  );
}

function ScoreCard({ score: h }: { score: ReturnType<typeof health> }) {
  const { openDialog } = useUi();
  const gain = h.win.max - h.win.pts;
  return (
    <button type="button" className="card tile score" onClick={() => openDialog(<ScoreDialog />)}>
      <h2>Health score</h2>
      <div className="sc">
        <b>
          {h.score}
          <small> / 100</small>
        </b>
        <span>
          <strong>{h.rank}</strong>
          {h.next ? `${h.next.left} ${plural(h.next.left, 'point')} to ${h.next.name}` : 'Top rank'}
        </span>
      </div>
      <div className="ranks">
        {RANKS.map(([from, name], i) => {
          const to = RANKS[i + 1]?.[0] ?? 100;
          const share = Math.max(0, Math.min(1, (h.score - from) / (to - from)));
          return (
            <div key={name} style={{ flex: to - from }} className={i === h.level ? 'on' : ''}>
              <div className="track">
                <i style={{ width: `${share * 100}%` }} />
              </div>
              <span>{name}</span>
            </div>
          );
        })}
      </div>
      <em>
        {gain >= 1 ? `Quickest win: ${h.win.name}, up to ${Math.round(gain)} more` : 'Nothing left to chase this week'}
      </em>
    </button>
  );
}

const MONTH_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)'];
function MonthCard({ progress: m }: { progress: ReturnType<typeof month> }) {
  const r = 50;
  const around = 2 * Math.PI * r;
  const gap = m.pct - m.time;
  const pace = Math.abs(gap) < 3 ? 'On pace' : gap > 0 ? 'Ahead of pace' : 'Behind pace';
  return (
    <a className="card tile mon" href="#calendar">
      <h2>Monthly progress</h2>
      <div className="mo">
        <svg viewBox="0 0 128 128" role="img" aria-label={`${m.pct}% of this month's targets done`}>
          <circle cx="64" cy="64" r={r} fill="none" stroke="var(--track)" strokeWidth="16" />
          {m.parts.map((q, i) => {
            const share = q.v / 3;
            const before = sum(m.parts.slice(0, i).map((p) => p.v / 3));
            return (
              share > 0.002 && (
                <circle
                  key={q.name}
                  cx="64"
                  cy="64"
                  r={r}
                  fill="none"
                  stroke={MONTH_COLORS[i]}
                  strokeWidth="16"
                  strokeDasharray={`${Math.max(1, share * around - 2).toFixed(1)} ${around.toFixed(1)}`}
                  strokeDashoffset={(-before * around).toFixed(1)}
                  transform="rotate(-90 64 64)"
                />
              )
            );
          })}
          <text x="64" y="75" textAnchor="middle">
            {m.pct}%
          </text>
        </svg>
        <ul>
          {m.parts.map((q, i) => (
            <li key={q.name}>
              <i style={{ background: MONTH_COLORS[i] }} />
              <span>{q.name}</span>
              <b>{Math.round(q.v * 100)}%</b>
            </li>
          ))}
        </ul>
      </div>
      <em>
        {m.pct >= 100 ? 'Month complete. Take a bow.' : `${pace}, ${m.left ? `${daysN(m.left)} left` : 'last day'}`}
      </em>
    </a>
  );
}

const Tile = ({ href, title, children }: { href: string; title: string; children: ReactNode }) => (
  <a className="card tile" href={href}>
    <h2>{title}</h2>
    {children}
  </a>
);

function WeightTile() {
  const { me, days, goals, targets: T } = usePerson();
  const kg = (k?: string) => latest(days, (d) => num(d.kg), k);
  const now = kg();
  const before = now && kg(addDays(now.x, -6));
  const change = now && before ? now.y - before.y : null;
  const goal = num(me.targetWeight);
  const trend = weightTrend(days, me);

  let pace: [string, string];
  if (goal && now && Math.abs(now.y - goal) < 0.3) pace = ['0', 'At your target'];
  else if (!goal) pace = ['–', 'Set a target weight'];
  else if (trend?.eta) pace = [nf(trend.eta), `${goal} kg by ${shortDate(addDays(today(), trend.eta))}`];
  else pace = ['–', trend ? `Not moving toward ${goal} kg` : 'Needs 3 weigh-ins over 10 days'];

  const path = weightPath(me, goals, days);
  const start = path && path.b === goal ? path.a : (series(days, (d) => num(d.kg))[0]?.y ?? 0);
  const arrow = change == null ? '' : change > 0.04 ? '▲' : change < -0.04 ? '▼' : '';
  return (
    <a className="card tile wt" href="#log-body">
      <div className="two">
        <div>
          <h2>Weight</h2>
          <b>
            {now ? nf(now.y, 1) : '–'} <small>kg</small>
          </b>
          <em>
            {!now
              ? 'Add a weigh-in'
              : change == null
                ? shortDate(now.x)
                : `${arrow} ${Math.abs(change).toFixed(1)} kg since ${shortDate(before!.x)}`}
          </em>
        </div>
        <div>
          <h2>Days to go at this pace</h2>
          <b>{pace[0]}</b>
          <em>{pace[1]}</em>
        </div>
      </div>
      {now && goal && !T.minor && Math.abs(start - goal) > 0.3 && <Rail from={start} now={now.y} to={goal} />}
    </a>
  );
}

/** Start, now and target weight on one line. */
function Rail({ from, now, to }: { from: number; now: number; to: number }) {
  const p = Math.max(0, Math.min(1, (from - now) / (from - to || 1))) * 100;
  return (
    <div className="rail">
      <div className="track">
        <i style={{ width: `${p}%` }} />
        <u style={{ left: `${p}%` }} />
      </div>
      <div>
        <span>
          Start <b>{nf(from, 1)}</b>
        </span>
        <span>{Math.round(p)}% there</span>
        <span>
          Target <b>{nf(to, 1)}</b>
        </span>
      </div>
    </div>
  );
}

function SleepTile() {
  const { days, targets: T } = usePerson();
  const t = today();
  const last = [t, addDays(t, -1)].find((k) => sleepOf(days[k], T.sleep));
  const s = last && sleepOf(days[last], T.sleep);
  return (
    <Tile href="#log-sleep" title="Sleep score">
      <b>{s ? s.score : '–'}</b>
      <em>{s ? hoursMinutes(s.h) + (last === t ? '' : ', yesterday') : 'Log last night'}</em>
      {last && <Night sleep={days[last].sleep} />}
    </Tile>
  );
}

/** Last night on an 8 pm to 10 am line. Sleep outside those hours is left off. */
function Night({ sleep }: { sleep?: Sleep | null }) {
  if (!sleep?.bed || !sleep.wake) return null;
  const at = (x: string) => {
    const [h, m] = x.split(':').map(Number);
    return (((h * 60 + m - 1200 + 1440) % 1440) / 840) * 100;
  };
  const [a, b] = [at(sleep.bed), at(sleep.wake)];
  if (a > 100 || b > 100 || b <= a) return null;
  return (
    <div className="night">
      <div className="sky">
        <Icon name="moon" />
        <div className="track">
          <i style={{ left: `${a}%`, width: `${b - a}%` }} />
        </div>
        <Icon name="sun" />
      </div>
      <div>
        <span>{sleep.bed}</span>
        <span>{sleep.wake}</span>
      </div>
    </div>
  );
}

function StreakTile({ run }: { run: number }) {
  const { days, targets: T } = usePerson();
  const best = records(days, T).find((r) => r.label === 'Longest streak');
  // Four weeks, oldest first. Filled means active.
  const month = [...Array(28)].map((_, i) => {
    const d = days[addDays(today(), i - 27)];
    return isActive(d) ? 'on' : d?.rest ? 'rec' : '';
  });
  const count = (kind: string) => month.filter((x) => x === kind).length;
  return (
    <Tile href="#calendar" title="Streak">
      <b>
        {run} <small>{plural(run, 'day')}</small>
      </b>
      <em>{best ? `Best ${best.value}` : 'Start one today'}</em>
      <div
        className="dots"
        role="img"
        aria-label={`${count('on')} of the last 28 days active, ${count('rec')} recovery`}
      >
        {month.map((kind, i) => (
          <i key={i} className={`${kind} ${i === 27 ? 'now' : ''}`} />
        ))}
      </div>
      <p className="wit">{streakLine(days, run)}</p>
    </Tile>
  );
}
