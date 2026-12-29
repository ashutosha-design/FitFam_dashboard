import { cleanDoc, deepMerge, splitPath } from './paths';
import type { Collection, Collections, Doc, Path, Store } from './types';

interface Watcher {
  collection: Collection;
  pid: string | null;
  onDocs: (docs: never[]) => void;
}

/** Sample data: it lives in this tab only and is never saved. */
export function createMemoryStore(seed: Record<string, Doc> = {}): Store {
  let data = { ...seed };
  const watchers = new Set<Watcher>();

  const list = (w: Watcher) =>
    Object.entries(data)
      .filter(([path, d]) => path.startsWith(w.collection + '/') && (!w.pid || d.pid === w.pid))
      .map(([path, d]) => ({ id: splitPath(path as Path)[1], ...d, _own: true })) as unknown as never[];
  const notify = () => watchers.forEach((w) => w.onDocs(list(w)));
  const put = (path: Path, d: Doc) => {
    data = { ...data, [path]: deepMerge(data[path] || {}, cleanDoc(d)) };
  };

  return {
    watch<C extends Collection>(collection: C, pid: string | null, onDocs: (docs: Collections[C][]) => void) {
      const w: Watcher = { collection, pid, onDocs };
      watchers.add(w);
      queueMicrotask(() => watchers.has(w) && w.onDocs(list(w)));
      return () => void watchers.delete(w);
    },
    async merge(path, d) {
      put(path, d);
      notify();
    },
    async mergeAll(changes) {
      changes.forEach(([path, d]) => put(path, d));
      notify();
    },
    async remove(path) {
      const [collection, id] = splitPath(path);
      data = Object.fromEntries(
        Object.entries(data).filter(([p, d]) => p !== path && !(collection === 'profiles' && d.pid === id)),
      );
      notify();
    },
  };
}
