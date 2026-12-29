import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';

const MemoryContext = createContext<Map<string, unknown> | null>(null);

/** Keeps drafts and view choices while someone moves between pages. Give it a key to start afresh for another person. */
export function MemoryProvider({ children }: { children: ReactNode }) {
  const [map] = useState(() => new Map<string, unknown>());
  return <MemoryContext value={map}>{children}</MemoryContext>;
}

/** Leaves a value for the next page to pick up with useRemembered. */
export function useRemember() {
  const map = useContext(MemoryContext)!;
  return useCallback((key: string, value: unknown) => void map.set(key, value), [map]);
}

/** useState that survives leaving the page. */
export function useRemembered<T>(key: string, initial: T | (() => T)) {
  const map = useContext(MemoryContext)!;
  const [value, setValue] = useState<T>(() =>
    map.has(key) ? (map.get(key) as T) : initial instanceof Function ? initial() : initial,
  );
  const set = useCallback(
    (next: T | ((old: T) => T)) =>
      setValue((old) => {
        const v = next instanceof Function ? next(old) : next;
        map.set(key, v);
        return v;
      }),
    [key, map],
  );
  return [value, set] as const;
}
