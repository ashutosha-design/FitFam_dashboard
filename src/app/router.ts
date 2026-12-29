import { useSyncExternalStore } from 'react';

export const LOG_TABS = ['workout', 'food', 'body', 'sleep', 'import'] as const;
export type LogTab = (typeof LOG_TABS)[number];
export type Route = 'home' | `log-${LogTab}` | 'calendar' | 'progress' | 'goals' | 'profile' | 'family';

const ROUTES = new Set<string>([
  'home',
  ...LOG_TABS.map((t) => 'log-' + t),
  'calendar',
  'progress',
  'goals',
  'profile',
  'family',
]);

// Pages live after the # so any static host works without redirect rules.
const read = (): Route => {
  const h = location.hash.slice(1);
  return ROUTES.has(h) ? (h as Route) : 'home';
};
const subscribe = (f: () => void) => {
  addEventListener('hashchange', f);
  return () => removeEventListener('hashchange', f);
};
export const useRoute = () => useSyncExternalStore(subscribe, read);
export const go = (route: Route) => {
  location.hash = route;
};
