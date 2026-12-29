import { sum } from '../../domain';
import { nf } from '../../lib/format';

type Share = [name: string, value: number];

/** Areas in proportion to minutes. Expects the largest first. */
export const TreeMap = ({ shares }: { shares: Share[] }) => (
  <div className="tree">
    <Branch shares={shares} width={2} height={1} largest={shares[0][1]} />
  </div>
);
/** Splits the list into two near-equal halves, again and again. */
function Branch({
  shares,
  width,
  height,
  largest,
}: {
  shares: Share[];
  width: number;
  height: number;
  largest: number;
}) {
  if (shares.length === 1) {
    const [name, v] = shares[0];
    return (
      <div className={`leaf ${v === largest ? 'on' : ''}`} title={`${name}, ${nf(v)} min`}>
        <b>
          {nf(v)}
          <small> min</small>
        </b>
        <span>{name}</span>
      </div>
    );
  }
  const total = sum(shares.map((s) => s[1]));
  let cut = 1;
  let first = shares[0][1];
  while (cut < shares.length - 1 && first + shares[cut][1] / 2 < total / 2) first += shares[cut++][1];
  const f = first / total;
  const wide = width >= height;
  const part = (list: Share[], share: number) => (
    <div style={{ flex: share }}>
      <Branch
        shares={list}
        width={wide ? width * share : width}
        height={wide ? height : height * share}
        largest={largest}
      />
    </div>
  );
  return (
    <div className={`split ${wide ? '' : 'col'}`}>
      {part(shares.slice(0, cut), f)}
      {part(shares.slice(cut), 1 - f)}
    </div>
  );
}

const COLORS = ['var(--s3)', 'var(--s1)', 'var(--mute)'];
/** Shares as 100 squares. Rounding goes to the largest remainders, so they always add up to 100. */
export function Waffle({ shares }: { shares: Share[] }) {
  const total = sum(shares.map((s) => s[1]));
  const exact = shares.map((s) => (s[1] / total) * 100);
  const cells = exact.map(Math.floor);
  exact
    .map((v, i) => [v - cells[i], i])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 100 - sum(cells))
    .forEach(([, i]) => cells[i]++);
  return (
    <>
      <div className="waffle" role="img" aria-label={shares.map(([name], i) => `${name} ${cells[i]}%`).join(', ')}>
        {cells.flatMap((n, i) =>
          [...Array(n)].map((_, j) => <i key={`${i}-${j}`} style={{ background: COLORS[i] }} />),
        )}
      </div>
      <div className="shares">
        {shares.map(([name], i) => (
          <div key={name}>
            <b>{cells[i]}%</b>
            <span>
              <i style={{ background: COLORS[i] }} />
              {name}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
