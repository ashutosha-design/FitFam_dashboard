import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { type Days, goalState, type ISODate, latest, num, type Targets, targets, today } from '../domain';
import { prefs } from '../lib/prefs';
import type { AdminStore, Doc, GoalDoc, Path, ProductDoc, ProfileDoc, Store } from '../store/types';
import { useUi } from './ui';

interface Portal {
  store: Store;
  email: string;
  demo: boolean;
  /** Only set for an admin. */
  admin: AdminStore | null;
  leaveDemo: () => void;
  ready: boolean;
  problem: string;

  /** Everyone this account may see. For an admin that is the whole family. */
  profiles: ProfileDoc[];
  /** Saved by this account. */
  ownProfiles: ProfileDoc[];
  allGoals: GoalDoc[];
  products: ProductDoc[];

  /** The person on screen. */
  me: ProfileDoc | null;
  days: Days;
  goals: GoalDoc[];
  /** Latest weight. */
  kg: number | null;
  targets: Targets;
  /** An admin looking at someone else's data can read it but not change it. The database enforces the same rule. */
  readOnly: boolean;

  selectPerson: (id: string | null) => void;
  save: (path: Path, data: Doc, done?: string, undo?: () => void) => Promise<boolean>;
  saveDay: (date: ISODate, data: Doc, done?: string, undo?: () => void) => Promise<boolean>;
  remove: (path: Path) => Promise<boolean>;
}
const PortalContext = createContext<Portal | null>(null);

export function usePortal(): Portal {
  const p = useContext(PortalContext);
  if (!p) throw new Error('usePortal needs a PortalProvider');
  return p;
}
/** For pages that only open once there is a profile. */
export function usePerson() {
  const p = usePortal();
  if (!p.me) throw new Error('No profile is open');
  return p as Portal & { me: ProfileDoc };
}

const REASONS: Record<string, string> = {
  42501: 'You can only change your own data, so this was not saved.',
  23514: 'That is too long to save. Shorten it and try again.',
  23505: 'That is already in the list.',
};
export const reason = (e: unknown) =>
  REASONS[(e as { code?: string } | null)?.code ?? ''] || 'Could not save. Check your connection and try again.';

const NO_DAYS: Days = {};
const REFRESH_EVERY = 120_000;

/** Entries made on another device show up when this one is opened again, and every two minutes while it is open. */
function useRefresh(store: Store) {
  useEffect(() => {
    if (!store.refresh) return;
    let checked = 0;
    const refresh = () => {
      if (document.hidden || Date.now() - checked < 10_000) return;
      checked = Date.now();
      void store.refresh?.();
    };
    document.addEventListener('visibilitychange', refresh);
    addEventListener('online', refresh);
    const t = setInterval(refresh, REFRESH_EVERY);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      removeEventListener('online', refresh);
      clearInterval(t);
    };
  }, [store]);
}

/** Draws everything again when the date changes, for a page left open overnight. */
function useToday() {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const t = setInterval(() => setDay(today()), 60_000);
    return () => clearInterval(t);
  }, []);
  return day;
}

interface Props {
  store: Store;
  email: string;
  demo: boolean;
  isAdmin: boolean;
  leaveDemo: () => void;
  children: ReactNode;
}
export function PortalProvider({ store, email, demo, isAdmin, leaveDemo, children }: Props) {
  const { toast } = useUi();
  const [profiles, setProfiles] = useState<ProfileDoc[] | null>(null);
  const [allGoals, setGoals] = useState<GoalDoc[]>([]);
  const [products, setProducts] = useState<ProductDoc[]>([]);
  const [log, setLog] = useState<{ pid: string; days: Days } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const day = useToday();
  useRefresh(store);

  useEffect(() => {
    const failed = (e: unknown) => {
      console.error(e);
      setProblem('Saved data could not be reached. What you see may be out of date.');
    };
    const slow = setTimeout(() => setProblem('Still trying to reach your saved data. Check your connection.'), 10_000);
    const stops = [
      store.watch(
        'profiles',
        null,
        (d) => {
          clearTimeout(slow);
          setProblem('');
          setProfiles([...d].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)));
        },
        (e) => {
          clearTimeout(slow);
          failed(e);
        },
      ),
      store.watch('goals', null, setGoals, failed),
      store.watch('foods', null, setProducts, failed),
    ];
    return () => {
      clearTimeout(slow);
      stops.forEach((stop) => stop());
    };
  }, [store]);

  const rememberAs = 'pid' + (demo ? '-demo' : '');
  const ownProfiles = useMemo(() => (profiles ?? []).filter((p) => p._own), [profiles]);
  const me = useMemo(() => {
    const last = prefs.get(rememberAs);
    return profiles?.find((p) => p.id === picked) ?? ownProfiles.find((p) => p.id === last) ?? ownProfiles[0] ?? null;
  }, [profiles, ownProfiles, picked, rememberAs]);
  const pid = me?.id ?? null;
  const readOnly = !!me && !me._own;

  useEffect(() => {
    if (pid && !readOnly) prefs.set(rememberAs, pid);
  }, [pid, readOnly, rememberAs]);

  useEffect(() => {
    if (!pid) return;
    return store.watch(
      'days',
      pid,
      (d) => setLog({ pid, days: Object.fromEntries(d.map((x) => [x.date, x])) }),
      (e) => {
        console.error(e);
        setProblem('Saved data could not be reached. What you see may be out of date.');
      },
    );
  }, [store, pid]);

  const loaded = !!log && log.pid === pid;
  const days = loaded ? log.days : NO_DAYS;
  const goals = useMemo(() => allGoals.filter((g) => g.pid === pid), [allGoals, pid]);

  const save = useCallback<Portal['save']>(
    async (path, data, done, undo) => {
      if (readOnly && !path.startsWith('foods/')) {
        toast(REASONS[42501]);
        return false;
      }
      try {
        await store.merge(path, data);
        if (done) toast(done, undo);
        return true;
      } catch (e) {
        console.error(e);
        toast(reason(e));
        return false;
      }
    },
    [store, readOnly, toast],
  );
  const saveDay = useCallback<Portal['saveDay']>(
    (date, data, done, undo) => save(`days/${pid}_${date}`, { pid, date, ...data }, done, undo),
    [save, pid],
  );
  const remove = useCallback<Portal['remove']>(
    async (path) => {
      try {
        await store.remove(path);
        return true;
      } catch (e) {
        console.error(e);
        toast(reason(e));
        return false;
      }
    },
    [store, toast],
  );

  // A finished goal keeps the date it was reached, even if the number later moves back.
  const marked = useRef(new Set<string>());
  useEffect(() => {
    if (!loaded || readOnly) return;
    for (const g of goals) {
      const key = [g.id, g.type, g.target, g.km].join();
      if (g.achievedOn || ['weekly', 'steps'].includes(g.type) || marked.current.has(key)) continue;
      if (!goalState(g, days).hit) continue;
      marked.current.add(key);
      void save(`goals/${g.id}`, { achievedOn: today() }, 'Goal achieved: ' + g.title);
    }
  }, [loaded, readOnly, goals, days, save]);

  const value = useMemo<Portal>(() => {
    const kg = latest(days, (d) => num(d.kg), day)?.y ?? null;
    return {
      store,
      email,
      demo,
      admin: (!demo && isAdmin && store.admin) || null,
      leaveDemo,
      ready: !!profiles,
      problem,
      profiles: profiles ?? [],
      ownProfiles,
      allGoals,
      products,
      me,
      days,
      goals,
      kg,
      targets: targets(me ?? {}, kg),
      readOnly,
      selectPerson: setPicked,
      save,
      saveDay,
      remove,
    };
  }, [
    store,
    email,
    demo,
    isAdmin,
    leaveDemo,
    problem,
    profiles,
    ownProfiles,
    allGoals,
    products,
    me,
    days,
    goals,
    day,
    readOnly,
    save,
    saveDay,
    remove,
  ]);
  return <PortalContext value={value}>{children}</PortalContext>;
}
