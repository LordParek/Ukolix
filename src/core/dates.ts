import type { Repeat, Task } from './types';
const p2 = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const day = (s: string) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const addDays = (s: string, n: number) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
export const weekday = (s: string) => (day(s).getDay() + 6) % 7; // 0 = pondělí
export const DAYS = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'];
export const SHORT = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];
const MONTHS = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
export const longDate = (s: string) => `${DAYS[weekday(s)]} ${day(s).getDate()}. ${MONTHS[day(s).getMonth()]}`;
export const time = (t: string) => t.replace(/^0/, '');
export const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`;
export const tasksWord = (n: number) => plural(n, 'úkol', 'úkoly', 'úkolů');

export function dateLabel(d: string, today: string): string {
  const diff = Math.round((day(d).getTime() - day(today).getTime()) / 864e5);
  if (diff === 0) return 'dnes';
  if (diff === 1) return 'zítra';
  if (diff === -1) return 'včera';
  const x = day(d), year = x.getFullYear() === day(today).getFullYear() || Math.abs(diff) < 180 ? '' : ` ${x.getFullYear()}`;
  return `${SHORT[weekday(d)]} ${x.getDate()}. ${x.getMonth() + 1}.${year}`;
}
export const whenLabel = (t: Pick<Task, 'due_date' | 'due_time'>, today: string) =>
  !t.due_date ? 'bez termínu' : dateLabel(t.due_date, today) + (t.due_time ? ' ' + time(t.due_time) : '');
export const dueAt = (t: Pick<Task, 'due_date' | 'due_time'>) => {
  if (!t.due_date || !t.due_time) return null;
  const d = day(t.due_date); d.setHours(+t.due_time.slice(0, 2), +t.due_time.slice(3, 5)); return d;
};
export type Bucket = 'late' | 'today' | 'tomorrow' | 'later' | 'none';
export function bucket(t: Task, now: Date): Bucket {
  if (!t.due_date) return 'none';
  const today = iso(now);
  if (t.due_date < today) return 'late';
  if (t.due_date === today) { const at = dueAt(t); return at && at < now ? 'late' : 'today'; }
  return t.due_date === addDays(today, 1) ? 'tomorrow' : 'later';
}
const monthDays = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
/** Další termín opakovaného úkolu po datu `from`. */
export function nextDate(r: Repeat, from: string): string {
  const d = day(from);
  if (r.freq === 'daily') return addDays(from, 1);
  if (r.freq === 'weekly') {
    const days = r.days?.length ? r.days : [weekday(from)];
    for (let i = 1; i <= 7; i++) { const x = addDays(from, i); if (days.includes(weekday(x))) return x; }
  }
  if (r.freq === 'monthly') {
    const want = r.day ?? d.getDate();
    for (let i = 0; i < 3; i++) {
      const y = d.getFullYear(), m = d.getMonth() + i, x = iso(new Date(y, m, Math.min(want, monthDays(y, m))));
      if (x > from) return x;
    }
  }
  const y = d.getFullYear() + 1;
  return iso(new Date(y, d.getMonth(), Math.min(d.getDate(), monthDays(y, d.getMonth()))));
}
export function repeatLabel(r: Repeat | null): string {
  if (!r) return '';
  if (r.freq === 'daily') return 'každý den';
  if (r.freq === 'weekly') return r.days?.length === 1 ? `každý týden, ${DAYS[r.days[0]]}` : `každý týden: ${(r.days ?? []).map((x) => SHORT[x]).join(', ')}`;
  if (r.freq === 'monthly') return `každý měsíc, ${r.day}. den`;
  return 'každý rok';
}
export const remindLabel = (m: number | null) => m === null ? 'žádné' : m === 0 ? 'v čas úkolu' : m < 60 ? `${m} minut předem` : m === 60 ? 'hodinu předem' : m === 1440 ? 'den předem' : m % 1440 === 0 ? `${m / 1440} dny předem` : `${Math.round(m / 60)} h předem`;
