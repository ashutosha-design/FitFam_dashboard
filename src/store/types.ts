import type { Day, Goal, Product, Profile } from '../domain';

/** What the database knows about a document besides its data. Keys starting with _ are never saved. */
export interface Meta {
  id: string;
  /** Saved by the signed-in account. */
  _own?: boolean;
  _owner?: string;
  _at?: string;
}
export interface Collections {
  profiles: Profile & Meta;
  goals: Goal & Meta;
  foods: Product & Meta;
  days: Day & Meta;
}
export type Collection = keyof Collections;
export type ProfileDoc = Collections['profiles'];
export type GoalDoc = Collections['goals'];
export type ProductDoc = Collections['foods'];

/** "profiles/<id>", "days/<profile id>_<date>" and so on. */
export type Path = `${Collection}/${string}`;
export type Doc = Record<string, unknown>;
export type Change = [Path, Doc];

export type Role = 'admin' | 'member';
export interface Member {
  email: string;
  name: string;
  role: Role;
  user_id: string | null;
  added_at: string;
  last_seen: string | null;
}

/** Every backend offers the same calls, so the rest of the app never talks to a database itself. */
export interface Store {
  /** Calls back with the current documents and again on every change. Days are watched one person at a time. */
  watch<C extends Collection>(
    collection: C,
    pid: string | null,
    onDocs: (docs: Collections[C][]) => void,
    onError?: (e: unknown) => void,
  ): () => void;
  /** Deep-merges, creating the document if needed. A null marks a removed entry. */
  merge(path: Path, data: Doc): Promise<void>;
  mergeAll(changes: Change[]): Promise<void>;
  /** Removing a profile removes its days and goals too. */
  remove(path: Path): Promise<void>;
  /** Picks up what was saved on another device. */
  refresh?(): Promise<unknown>;
  admin?: AdminStore;
}

/** The database refuses these for everyone except an admin. */
export interface AdminStore {
  members(): Promise<Member[]>;
  addMember(email: string, name: string): Promise<void>;
  setRole(email: string, role: Role): Promise<void>;
  removeMember(email: string): Promise<void>;
  recentDays(from: string): Promise<Collections['days'][]>;
}
