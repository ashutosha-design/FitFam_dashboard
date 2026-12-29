export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const diff = (a: string, b: string) => Math.round((+parse(b) - +parse(a)) / 864e5);
export const today = () => iso(new Date());
export const weekStart = (s: string) => addDays(s, -((parse(s).getDay() + 6) % 7)); // Monday
