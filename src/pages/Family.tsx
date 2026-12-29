import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePortal, reason } from '../app/portal';
import { go } from '../app/router';
import { useUi } from '../app/ui';
import { CloseButton, Field, Form } from '../components/form';
import { Avatar } from '../components/ui';
import {
  addDays,
  type Days,
  dayStats,
  goalState,
  health,
  iso,
  latest,
  num,
  series,
  sorted,
  streak,
  sum,
  targets,
  today,
} from '../domain';
import { nf, niceDate, plural, signed } from '../lib/format';
import type { AdminStore, Collections, Member, ProfileDoc, Role } from '../store/types';

interface FamilyData {
  members: Member[];
  /** The last 90 days for each profile. */
  days: Record<string, Days>;
}
const byPerson = (list: Collections['days'][]) => {
  const out: Record<string, Days> = {};
  for (const d of list) (out[d.pid] ??= {})[d.date] = d;
  return out;
};

/** Everyone at a glance, and the list of who may sign in. Only an admin gets here. */
export default function Family({ admin }: { admin: AdminStore }) {
  const { store } = usePortal();
  const { toast } = useUi();
  const [data, setData] = useState<FamilyData | 'loading' | 'failed'>('loading');
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latestLoad.current;
    let next: FamilyData | 'failed';
    try {
      const [members, days] = await Promise.all([
        admin.members(),
        admin.recentDays(addDays(today(), -89)),
        store.refresh?.(),
      ]);
      next = { members, days: byPerson(days) };
    } catch (e) {
      console.error(e);
      next = 'failed';
    }
    if (mine === latestLoad.current) setData(next);
  }, [admin, store]);
  useEffect(() => {
    void load();
    const loads = latestLoad;
    return () => void loads.current++;
  }, [load]);
  const reload = () => {
    setData('loading');
    void load();
  };

  async function add(form: FormData) {
    const email = String(form.get('email')).trim().toLowerCase();
    try {
      await admin.addMember(email, String(form.get('name')).trim());
    } catch (e) {
      return toast(reason(e));
    }
    toast(`${email} can now sign in`);
    await load();
  }

  if (data === 'loading')
    return (
      <>
        <div className="head">
          <h1>Family</h1>
        </div>
        <p className="wait">Loading everyone…</p>
      </>
    );
  if (data === 'failed')
    return (
      <>
        <div className="head">
          <h1>Family</h1>
        </div>
        <div className="card act sb">
          <p>Could not load the family.</p>
          <button type="button" onClick={reload}>
            Try again
          </button>
        </div>
      </>
    );
  return (
    <>
      <div className="head">
        <h1>Family</h1>
        <button type="button" className="end" onClick={reload}>
          Refresh
        </button>
      </div>
      <ul className="fam">
        {data.members.map((m) => (
          <MemberCard key={m.email} member={m} days={data.days} admin={admin} onChange={load} />
        ))}
      </ul>
      {/* A new key clears the boxes once someone has been added. */}
      <Form key={data.members.length} className="card stk" onSubmit={add}>
        <div>
          <h2>Let someone in</h2>
          <small>They sign in with this Google address. Then send them the link to this site.</small>
        </div>
        <div className="form">
          <Field
            label="Google email"
            name="email"
            type="email"
            wrap="half"
            required
            maxLength={120}
            autoComplete="off"
          />
          <Field label="Name (optional)" name="name" wrap="half" maxLength={60} autoComplete="off" />
        </div>
        <div>
          <button type="submit" className="pri">
            Add to the list
          </button>
        </div>
      </Form>
    </>
  );
}

interface MemberCardProps {
  member: Member;
  days: Record<string, Days>;
  admin: AdminStore;
  onChange: () => Promise<void>;
}
function MemberCard({ member: m, days, admin, onChange }: MemberCardProps) {
  const { email, profiles } = usePortal();
  const { toast, openDialog } = useUi();
  const [busy, setBusy] = useState(false);
  const people = m.user_id ? profiles.filter((p) => p._owner === m.user_id) : [];
  const other: Role = m.role === 'admin' ? 'member' : 'admin';
  async function changeRole() {
    setBusy(true);
    try {
      await admin.setRole(m.email, other);
      toast(other === 'admin' ? 'They can now see everyone and manage the list' : 'Now a member');
    } catch (e) {
      toast(reason(e));
    }
    await onChange();
    setBusy(false);
  }
  return (
    <li className="card stk">
      <div className="act sb">
        <div>
          <b>{m.name || m.email}</b> {m.role === 'admin' && <span className="tag i">Admin</span>}
          <small className="blk">
            {m.name && m.email + ', '}
            {m.last_seen ? `last opened ${niceDate(iso(new Date(m.last_seen)))}` : 'has not signed in yet'}
          </small>
        </div>
        {m.email === email.toLowerCase() ? (
          <small>You</small>
        ) : (
          <div className="act">
            <button type="button" disabled={busy} onClick={changeRole}>
              {other === 'admin' ? 'Make admin' : 'Make member'}
            </button>
            <button
              type="button"
              className="txt"
              onClick={() => openDialog(<RemoveDialog email={m.email} admin={admin} onDone={onChange} />)}
            >
              Remove
            </button>
          </div>
        )}
      </div>
      {people.map((p) => (
        <PersonSummary key={p.id} person={p} days={days[p.id] ?? {}} />
      ))}
      {!people.length && m.last_seen && <p className="sm">No profile yet.</p>}
    </li>
  );
}

function PersonSummary({ person: p, days }: { person: ProfileDoc; days: Days }) {
  const { allGoals, selectPerson } = usePortal();
  const figures = useMemo(() => {
    const goals = allGoals.filter((g) => g.pid === p.id);
    const now = latest(days, (d) => num(d.kg));
    const first = series(days, (d) => num(d.kg))[0];
    const T = targets(p, now?.y);
    const h = health(p, days, goals, T);
    const active = sum([...Array(7)].map((_, i) => dayStats(days[addDays(today(), -i)], T).min));
    const run = streak(days);
    const reached = goals.filter((g) => g.achievedOn || goalState(g, days).status === 'Achieved').length;
    const change = now && first && now.x !== first.x ? now.y - first.y : null;
    return [
      ['Health score', h.score, h.rank],
      ['Active, 7 days', nf(active), 'minutes'],
      ['Streak', run, plural(run, 'day')],
      ['Weight', now ? nf(now.y, 1) : '–', change == null ? 'kg' : `kg, ${signed(change)} in 90 days`],
      ['Goals', `${reached}/${goals.length}`, 'reached'],
    ];
  }, [allGoals, days, p]);
  const last = sorted(days).pop();
  return (
    <div className="kin">
      <div className="act sb">
        <div className="act">
          <Avatar name={p.name} />
          <div>
            <b>{p.name}</b>
            <small>{last ? `Last logged ${niceDate(last)}` : 'Nothing logged in the last 90 days'}</small>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            selectPerson(p.id);
            go('home');
          }}
        >
          {p._own ? 'Open' : 'View all'}
        </button>
      </div>
      <div className="figs">
        {figures.map(([label, value, note]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <small>{note}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function RemoveDialog({ email, admin, onDone }: { email: string; admin: AdminStore; onDone: () => Promise<void> }) {
  const { toast, closeDialog } = useUi();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <h2 id="dlgt">Remove {email}?</h2>
      <p style={{ margin: '10px 0 16px' }}>
        They lose access straight away. Their data is kept, and comes back if you add them again.
      </p>
      <div className="act">
        <button
          type="button"
          className="pri"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await admin.removeMember(email);
              toast('Removed from the list');
            } catch (e) {
              toast(reason(e));
            }
            closeDialog();
            await onDone();
          }}
        >
          Remove
        </button>
        <CloseButton>Cancel</CloseButton>
      </div>
    </>
  );
}
