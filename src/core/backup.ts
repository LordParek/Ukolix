/** Záloha: jeden soubor se všemi úkoly, skupinami a nastavením. Jednou týdně sama, kdykoli tlačítkem. */
import { ANDROID, calendarServer, DESKTOP, native } from './device';
import { iso } from './dates';
import { change, get, saveSettings, set, uuid } from './store';
import type { Group, Settings, Task } from './types';

interface File1 { ukolix: 1; kdy: string; user: string; tasks: Task[]; groups: Group[]; settings: Settings }
const KEEP = 8, WEEK = 7 * 864e5, key = () => `ukolix:zaloha:${get().user?.id}`;
export const last = (): { at: string; where: string } | null => { try { return JSON.parse(localStorage.getItem(key()) ?? 'null'); } catch { return null; } };
const name = () => `Ukolix-zaloha-${iso(new Date())}.json`;
export function make(): string {
  const s = get(), b: File1 = { ukolix: 1, kdy: new Date().toISOString(), user: s.user!.id, tasks: Object.values(s.tasks).filter((t) => !t.deleted), groups: Object.values(s.groups).filter((g) => !g.deleted), settings: s.settings }; return JSON.stringify(b, null, 1);
}
/** Uloží soubor do zařízení a vrátí, kam. */
export async function saveFile(): Promise<string> {
  const json = make(); let where = '';
  if (DESKTOP) where = (await window.ukolix!.saveBackup(name(), json, KEEP)).where; else if (ANDROID) where = (await native.saveBackup({ name: name(), json, keep: KEEP })).where;
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); where = 'Stažené soubory'; }
  if (!where) throw new Error('Zálohu se nepovedlo uložit.'); localStorage.setItem(key(), JSON.stringify({ at: new Date().toISOString(), where })); return where;
}
export async function saveDisk(): Promise<void> { await calendarServer({ typ: 'zaloha', nazev: name(), data: make() }); saveSettings({ diskAt: new Date().toISOString() }); }
const old = (at?: string) => !at || Date.now() - Date.parse(at) > WEEK;
/** Týdenní záloha. V prohlížeči ne, tam by se soubor stahoval sám od sebe. */
export async function weekly() {
  const s = get(); if (!s.user || s.user.id === 'mistni' || !s.online || !Object.keys(s.tasks).length) return;
  try { if ((DESKTOP || ANDROID) && old(last()?.at)) await saveFile(); } catch (e) { console.warn('záloha', e); }
  try { if (s.settings.gcal?.disk && old(s.settings.diskAt)) await saveDisk(); } catch (e) { console.warn('záloha na Disk', e); }
}
export interface Found { kdy: string; tasks: Task[]; groups: Group[]; mine: boolean }
/** Co v záloze je a teď to chybí. Nic nepřepisuje. */
export function compare(json: string): Found {
  let b: File1; try { b = JSON.parse(json); } catch { throw new Error('Tohle není záloha z Úkolixu.'); }
  if (b?.ukolix !== 1 || !Array.isArray(b.tasks) || !Array.isArray(b.groups) || !b.tasks.every((t) => t && typeof t.id === 'string' && typeof t.title === 'string' && t.title)) throw new Error('Tohle není záloha z Úkolixu.');
  const s = get(), mine = b.user === s.user!.id, has = (t: Task) => (mine ? s.tasks[t.id] && !s.tasks[t.id].deleted : Object.values(s.tasks).some((x) => !x.deleted && x.title === t.title && x.due_date === t.due_date && x.created_at === t.created_at));
  const tasks = b.tasks.filter((t) => !has(t)), used = new Set(tasks.map((t) => t.group_id)); return { kdy: b.kdy, tasks, groups: b.groups.filter((g) => used.has(g.id)), mine };
}
export function restore(f: Found) {
  const s = get(), map = new Map<string, string | null>(), groups = { ...s.groups }, dirty = { ...s.dirty }, members = [...s.members], me = s.user!.id;
  for (const g of f.groups) {
    const now = groups[g.id]; if (now && !now.deleted) { map.set(g.id, g.id); continue; } const twin = Object.values(groups).find((x) => !x.deleted && x.name === g.name); if (twin) { map.set(g.id, twin.id); continue; }
    const id = uuid(); map.set(g.id, id); groups[id] = { id, name: g.name.slice(0, 60), owner: me, deleted: false, kind: g.kind ?? 'tasks', updated_at: new Date().toISOString() }; dirty[id] = 'group'; members.push({ group_id: id, user_id: me });
  }
  set({ groups, dirty, members });
  change(f.tasks.map((t): Task => ({ id: f.mine ? t.id : uuid(), group_id: t.group_id ? map.get(t.group_id) ?? null : null, owner: me, title: t.title.slice(0, 500), note: t.note ?? '', priority: t.priority ?? 2, due_date: t.due_date ?? null, due_time: t.due_time ?? null, remind: t.remind ?? null, calendar: !!t.calendar, repeat: t.repeat ?? null, checklist: t.checklist ?? [], done_at: t.done_at ?? null, done_by: t.done_at ? me : null, deleted: false, moves: 0, created_at: t.created_at, updated_at: new Date().toISOString() })), `Vráceno ze zálohy: ${f.tasks.length}`);
}
