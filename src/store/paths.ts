import type { Collection, Doc, Path } from './types';

export const splitPath = (path: Path): [Collection, string] => {
  const at = path.indexOf('/');
  return [path.slice(0, at) as Collection, path.slice(at + 1)];
};

const isObject = (x: unknown): x is Doc => !!x && typeof x === 'object' && !Array.isArray(x);

export const deepMerge = (a: Doc, b: Doc): Doc => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const had = out[k];
    out[k] = isObject(v) && isObject(had) ? deepMerge(had, v) : v;
  }
  return out;
};

/** Drops the keys that describe a document rather than belong to it. */
export const cleanDoc = (d: Doc): Doc => Object.fromEntries(Object.entries(d).filter(([k]) => k[0] !== '_'));
