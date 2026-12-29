import type { SupabaseClient } from '@supabase/supabase-js';
import { cleanDoc, splitPath } from './paths';
import type { Change, Collection, Collections, Member, Meta, Store } from './types';

/** Supabase returns at most this many rows at once. */
const PAGE = 1000;
const BATCH = 100;

type Row = { id: string; pid: string; date: string; owner: string; updated_at: string; data: Record<string, unknown> };
type AnyDoc = Meta & { pid?: string };

const ORDER: Record<Collection, string[]> = {
  profiles: ['id'],
  foods: ['id'],
  goals: ['id'],
  days: ['pid', 'date'],
};
function toDoc(c: Collection, r: Row, uid: string): AnyDoc {
  const base = { ...r.data, _at: r.updated_at };
  if (c === 'days') return { ...base, id: `${r.pid}_${r.date}`, pid: r.pid, date: r.date } as AnyDoc;
  if (c === 'goals') return { ...base, id: r.id, pid: r.pid };
  return { ...base, id: r.id, _own: r.owner === uid, _owner: r.owner };
}

interface Watcher {
  collection: Collection;
  pid: string | null;
  onDocs: (docs: never[]) => void;
  onError?: (e: unknown) => void;
  docs: Map<string, AnyDoc> | null;
  failed?: boolean;
}

/** The database's own "not allowed" code, for a change that silently matched no rows. */
const notAllowed = () => Object.assign(new Error('Not allowed'), { code: '42501' });

function check<T>({ data, error }: { data: T; error: unknown }): NonNullable<T> {
  if (error) throw error;
  return data as NonNullable<T>;
}

export function createCloudStore(sb: SupabaseClient, uid: string): Store {
  const watchers = new Set<Watcher>();
  let writes = 0;
  let busy = 0;
  let chain: Promise<unknown> = Promise.resolve();

  async function read(c: Collection, pid: string | null, since: string | null): Promise<AnyDoc[]> {
    const out: AnyDoc[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = sb.from(c).select('*');
      if (pid) q = q.eq('pid', pid);
      if (since) q = q.gte('updated_at', since);
      for (const column of ORDER[c]) q = q.order(column);
      const rows = check(await q.range(from, from + PAGE - 1).abortSignal(AbortSignal.timeout(20000))) as Row[];
      out.push(...rows.map((r) => toDoc(c, r, uid)));
      if (rows.length < PAGE) return out;
    }
  }

  const give = (w: Watcher) => {
    if (watchers.has(w) && w.docs) w.onDocs([...w.docs.values()] as never[]);
  };

  /** Reads again if something was saved meanwhile, so an old answer never replaces a newer entry. */
  async function load(w: Watcher) {
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const at = writes;
        const newest = w.docs ? [...w.docs.values()].reduce((a, d) => (d._at! > a ? d._at! : a), '') : '';
        // Days are many and are never deleted one by one, so later reads only ask for what changed.
        const since = w.collection === 'days' && newest ? new Date(+new Date(newest) - 10000).toISOString() : null;
        const docs = await read(w.collection, w.pid, since);
        if (at !== writes || busy) {
          await chain.catch(() => {});
          continue;
        }
        const before = w.docs;
        w.docs = new Map([...(since && before ? before : []), ...docs.map((d) => [d.id, d] as const)]);
        const same = before && before.size === w.docs.size && docs.every((d) => before.get(d.id)?._at === d._at);
        if (!same || w.failed) give(w);
        w.failed = false;
        return;
      }
    } catch (e) {
      w.failed = true;
      if (watchers.has(w)) w.onError?.(e);
    }
  }

  /** Saves run one after another, so quick taps land in the order they were made. */
  function queue<T>(job: () => Promise<T>): Promise<T> {
    busy++;
    const p = chain
      .catch(() => {})
      .then(job)
      .finally(() => {
        writes++;
        busy--;
      });
    chain = p.catch(() => {});
    return p;
  }

  const mergeAll = (changes: Change[]) =>
    queue(async () => {
      for (let i = 0; i < changes.length; i += BATCH) {
        const part = changes.slice(i, i + BATCH).map(([path, d]) => {
          const [c, id] = splitPath(path);
          return { c, id, data: cleanDoc(d) };
        });
        const rows = check(
          await sb.rpc('save_docs', { docs: part }).abortSignal(AbortSignal.timeout(30000)),
        ) as unknown as Row[];
        const hit = new Set<Watcher>();
        rows.forEach((r, j) => {
          const { c } = part[j];
          const d = toDoc(c, r, uid);
          for (const w of watchers)
            if (w.collection === c && w.docs && (!w.pid || d.pid === w.pid)) {
              w.docs.set(d.id, d);
              hit.add(w);
            }
        });
        hit.forEach(give);
      }
    });

  return {
    watch<C extends Collection>(
      collection: C,
      pid: string | null,
      onDocs: (docs: Collections[C][]) => void,
      onError?: (e: unknown) => void,
    ) {
      const w: Watcher = { collection, pid, onDocs, onError, docs: null };
      watchers.add(w);
      void load(w);
      return () => void watchers.delete(w);
    },
    merge: (path, data) => mergeAll([[path, data]]),
    mergeAll,
    remove: (path) =>
      queue(async () => {
        const [c, id] = splitPath(path);
        const gone = check(
          await sb.from(c).delete().eq('id', id).select('id').abortSignal(AbortSignal.timeout(20000)),
        ) as unknown[];
        if (!gone.length) throw notAllowed();
        for (const w of watchers) {
          if (!w.docs) continue;
          let hit = w.collection === c && w.docs.delete(id);
          if (c === 'profiles') for (const d of w.docs.values()) if (d.pid === id) hit = w.docs.delete(d.id);
          if (hit) give(w);
        }
      }),
    refresh: () => Promise.all([...watchers].map(load)),
    admin: {
      members: async () => check(await sb.from('members').select('*').order('added_at')) as Member[],
      addMember: async (email, name) => void check(await sb.from('members').insert({ email, name })),
      setRole: async (email, role) => {
        const rows = check(await sb.from('members').update({ role }).eq('email', email).select('email')) as unknown[];
        if (!rows.length) throw notAllowed();
      },
      removeMember: async (email) => {
        const rows = check(await sb.from('members').delete().eq('email', email).select('email')) as unknown[];
        if (!rows.length) throw notAllowed();
      },
      recentDays: async (from) => {
        const out: Collections['days'][] = [];
        for (let at = 0; ; at += PAGE) {
          const rows = check(
            await sb
              .from('days')
              .select('*')
              .gte('date', from)
              .order('pid')
              .order('date')
              .range(at, at + PAGE - 1),
          ) as Row[];
          out.push(...rows.map((r) => toDoc('days', r, uid) as unknown as Collections['days']));
          if (rows.length < PAGE) return out;
        }
      },
    },
  };
}
