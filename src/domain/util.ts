import type { Entries, WithId } from './types';

export const num = (v: unknown): number | null => (v === '' || v == null || Number.isNaN(+v) ? null : +v);
export const avg = (a: number[]): number => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const items = <T>(o: Entries<T> | null | undefined): WithId<T>[] =>
  Object.entries(o || {})
    .filter((e): e is [string, T] => !!e[1])
    .map(([id, v]) => ({ id, ...v }));
