import { vi } from 'vitest';
import type { Day, Days, ISODate } from '../src/domain';

/** Fixes the clock, because most calculations look at "today". */
export const freeze = (at = '2026-12-29T15:30:00') => vi.useFakeTimers({ toFake: ['Date'], now: new Date(at) });

/** Builds a log from { date: fields }. */
export const log = (entries: Record<ISODate, Partial<Day>>): Days =>
  Object.fromEntries(Object.entries(entries).map(([date, d]) => [date, { pid: 'p', date, ...d }]));

export const run = (min = 30, km = 5) => ({ w: { type: 'run', min, km, intensity: 'vigorous' as const } });
