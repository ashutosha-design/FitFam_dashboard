import { addDays, type ISODate, pad, parse, today } from '../domain';

/** 12345.6 -> "12,346", and a dash when there is nothing to show. */
export const nf = (v: number | null | undefined, digits = 0) =>
  v == null || Number.isNaN(v) ? '–' : v.toLocaleString('en-IN', { maximumFractionDigits: digits });

const SHORT: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
export const LONG_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
/** "Today", "Yesterday", or the date. */
export const niceDate = (s: ISODate, o = SHORT) =>
  s === today() ? 'Today' : s === addDays(today(), -1) ? 'Yesterday' : dateText(s, o);
export const dateText = (s: ISODate, o: Intl.DateTimeFormatOptions) => parse(s).toLocaleDateString('en-IN', o);
export const shortDate = (s: ISODate) => dateText(s, { day: 'numeric', month: 'short' });

export const hoursMinutes = (h: number) => `${Math.floor(h + 1e-6)} h ${pad(Math.round((h % 1) * 60) % 60)}`;
export const clock = (d = new Date()) => pad(d.getHours()) + ':' + pad(d.getMinutes());
export const minSec = (seconds: number) => `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;

export const plural = (n: number, one: string, many = one + 's') => (n === 1 ? one : many);
export const daysN = (n: number) => `${nf(n)} ${plural(n, 'day')}`;
export const signed = (v: number, digits = 1) => `${v > 0.04 ? '▲' : v < -0.04 ? '▼' : ''} ${nf(Math.abs(v), digits)}`;
export const firstName = (name: string) => name.split(' ')[0];

/** A blank box for a missing value, for inputs. */
export const text = (v: unknown) => (v == null ? '' : String(v));
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
