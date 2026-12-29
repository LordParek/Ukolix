export type Freq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export interface Repeat { freq: Freq; days?: number[]; day?: number }
export interface Check { t: string; d: boolean }
export interface Task {
  id: string; group_id: string | null; owner: string; title: string; note: string; priority: 1 | 2 | 3;
  due_date: string | null; due_time: string | null; remind: number | null; calendar: boolean; repeat: Repeat | null;
  checklist: Check[]; done_at: string | null; done_by: string | null; deleted: boolean; created_at: string; updated_at: string;
  /** Kolikrát se úkol odložil na pozdější den. Po odpovědi, co s ním, začíná znovu od nuly. */
  moves: number;
}
export interface Group { id: string; name: string; owner: string; deleted: boolean; updated_at: string; /** list = nákupní seznam: jen položky k odškrtnutí. */ kind: 'tasks' | 'list' }
export interface Member { group_id: string; user_id: string }
export interface Fix { veta: string; ukol: { title: string; group?: string; priority?: number } }
export interface Settings {
  theme: 'light' | 'dark' | 'auto'; remind: number | null; priority: 1 | 2 | 3;
  morning: string | null; evening: string | null; readAloud: boolean;
  order: string[]; boards: string[]; hidden: string[]; updated_at: string;
  /** Kdo zapisuje do kalendáře: telefon sám, nebo počítač přes stránku Google kalendáře. */
  calendar?: 'phone' | 'web'; calWeb?: string[];
  /** Slova, která přepis řeči plete: jména, názvy, odborné výrazy. */
  words?: string[];
  /** Za kolik minut připomenout ještě jednou, když člověk nezareaguje. null = už ne. */
  again?: number | null;
  /** Věty, u kterých člověk nový úkol před uložením sám opravil. Podle nich příště rozumí líp. */
  fixes?: Fix[];
  /** Kdy projít úkoly bez termínu. Den je u týdne 0 (pondělí) až 6, u měsíce 1 až 31. null = vypnuto. */
  loose?: { freq: 'daily' | 'weekly' | 'monthly'; day: number; time: string } | null;
  /** Barvy skupin, které si člověk vybral. */
  colors?: Record<string, number>;
  /** Google kalendář propojený přihlášením. Klíče má jen server. */
  gcal?: { linked: boolean; email?: string; disk?: boolean } | null;
  /** Hlídat úkoly, které se pořád odkládají. */
  stuck?: boolean;
  /** Poslední záloha na Google Disk. */
  diskAt?: string;
}
/** Co má aplikace udělat. Stejný tvar vrací umělá inteligence i rozbor přímo v zařízení. */
export interface Action {
  type: 'add' | 'update' | 'done' | 'undone' | 'delete' | 'brief' | 'evening' | 'undo' | 'yes' | 'no' | 'keep' | 'ask' | 'unknown' | 'buy' | 'bought';
  task?: number | null; title?: string | null; note?: string | null; group?: string | null; priority?: number | null;
  date?: string | null; time?: string | null; clear_date?: boolean; remind?: number | null; calendar?: boolean | null;
  repeat?: string | null; repeat_days?: number[] | null; repeat_day?: number | null; checklist?: string[] | null; question?: string | null;
}
export const PRIO: Record<number, string> = { 1: 'Nízká', 2: 'Střední', 3: 'Vysoká' };
