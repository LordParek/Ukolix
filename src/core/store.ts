import { useSyncExternalStore } from 'react';
import { bucket, dateLabel, iso, nextDate, tasksWord, time, whenLabel } from './dates';
import { norm } from './parse';
import { matchItems } from './shop';
import type { Action, Group, Member, Repeat, Settings, Task } from './types';

export interface State {
  user: { id: string; email: string } | null; ready: boolean;
  tasks: Record<string, Task>; groups: Record<string, Group>; members: Member[]; names: Record<string, string>;
  settings: Settings; dirty: Record<string, 'task' | 'group' | 'settings'>; online: boolean; error: string;
}
export const defaults: Settings = { theme: 'auto', remind: 60, priority: 2, morning: '07:30', evening: '20:00', readAloud: true, order: [], boards: [], hidden: [], updated_at: '1970-01-01T00:00:00.000Z' };
const empty = (): State => ({ user: null, ready: false, tasks: {}, groups: {}, members: [], names: {}, settings: defaults, dirty: {}, online: false, error: '' });
export const NONE = ''; // skupina Nezařazené

let state = empty();
const subs = new Set<() => void>(), key = (u: string) => 'ukolix:' + u;
let writer = '';
const emit = () => subs.forEach((f) => f());
export const get = () => state;
export function set(p: Partial<State>, save = true) {
  state = { ...state, ...p };
  if (save && state.user) {
    const { tasks, groups, members, names, settings, dirty } = state;
    writer = JSON.stringify({ tasks, groups, members, names, settings, dirty });
    try { localStorage.setItem(key(state.user.id), writer); } catch { state = { ...state, error: 'V zařízení došlo místo.' }; }
  }
  emit();
}
export const useStore = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), get, get);
export const subscribe = (f: () => void) => (subs.add(f), () => { subs.delete(f); });
function load(id: string): Partial<State> {
  try { const s: Partial<State> = JSON.parse(localStorage.getItem(key(id)) ?? '{}'); Object.values(s.tasks ?? {}).forEach((t) => { t.moves ??= 0; }); Object.values(s.groups ?? {}).forEach((g) => { g.kind ??= 'tasks'; }); return s; } catch { return {}; } // starší verze tyhle údaje neměla
}
export function open(user: { id: string; email: string } | null) {
  if (!user) { state = { ...empty(), ready: true }; emit(); return; }
  const saved = load(user.id);
  state = { ...empty(), ...saved, settings: { ...defaults, ...saved.settings }, user, ready: true }; emit();
}
// Okno rychlého diktování a hlavní okno si změny předávají přes úložiště.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => {
  if (state.user && e.key === key(state.user.id) && e.newValue && e.newValue !== writer) { const s = load(state.user.id); state = { ...state, ...s, settings: { ...defaults, ...s.settings } }; emit(); }
});

const stamp = () => new Date().toISOString();
const later = (old?: string) => { const n = stamp(); return old && old >= n ? new Date(Date.parse(old) + 1).toISOString() : n; };
export const uuid = () => crypto.randomUUID();
/** Stejný opakovaný úkol dokončený na dvou zařízeních nevytvoří dvě kopie. */
export function derived(id: string, date: string) {
  const h = (seed: number) => { let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed; for (const c of id + date) { const n = c.charCodeAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0'); };
  const x = h(1) + h(2); return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20, 32)}`;
}

// ---- čtení
export const isList = (id: string | null, s = state) => !!id && s.groups[id]?.kind === 'list' && !s.groups[id].deleted;
/** Úkoly. Položky nákupu mezi ně nepatří, mají items(). */
export const alive = (s = state) => Object.values(s.tasks).filter((t) => !t.deleted && !isList(t.group_id, s));
export const items = (group: string, s = state) => Object.values(s.tasks).filter((t) => !t.deleted && t.group_id === group).sort((a, b) => a.created_at.localeCompare(b.created_at));
export const active = (s = state) => alive(s).filter((t) => !t.done_at);
export const groupsOf = (s = state): Group[] => {
  const all = Object.values(s.groups).filter((g) => !g.deleted), at = (g: Group) => { const i = s.settings.order.indexOf(g.id); return i < 0 ? 999 : i; };
  return all.sort((a, b) => at(a) - at(b) || a.name.localeCompare(b.name, 'cs'));
};
/** Skupiny, do kterých patří úkoly. */
export const taskGroups = (s = state) => groupsOf(s).filter((g) => g.kind !== 'list');
export const shopList = (s = state): Group | undefined => groupsOf(s).find((g) => g.kind === 'list');
export const toBuy = (s = state) => groupsOf(s).filter((g) => g.kind === 'list').flatMap((g) => items(g.id, s)).filter((t) => !t.done_at);
export const groupName = (id: string | null, s = state) => (id && s.groups[id] && !s.groups[id].deleted ? s.groups[id].name : 'Nezařazené');
export const HUES: [number, string][] = [[165, 'zelenomodrá'], [265, 'fialová'], [28, 'oranžová'], [210, 'modrá'], [335, 'růžová'], [100, 'zelená'], [50, 'žlutá'], [0, 'červená'], [190, 'tyrkysová'], [295, 'purpurová']];
/** Barva skupiny: vybraná v nastavení, jinak automatická. Automatické se neopakují, dokud barvy stačí. */
export function groupHue(id: string | null, s = state): number | null {
  if (!id || !s.groups[id] || s.groups[id].deleted) return null; const own = s.settings.colors ?? {}; if (own[id] !== undefined) return own[id];
  const all = Object.values(s.groups).filter((g) => !g.deleted), used = new Set(all.map((g) => HUES.findIndex(([h]) => h === own[g.id])).filter((i) => i >= 0));
  for (const g of all.filter((x) => own[x.id] === undefined).map((x) => x.id).sort()) { if (used.size >= HUES.length) used.clear(); const i = HUES.findIndex((_, n) => !used.has(n)); used.add(i); if (g === id) return HUES[i][0]; } return null;
}
export const isShared = (id: string, s = state) => s.members.filter((m) => m.group_id === id).length > 1;
export const partners = (id: string, s = state) => s.members.filter((m) => m.group_id === id && m.user_id !== s.user?.id).map((m) => s.names[m.user_id] || 'druhý člověk');
export const inGroup = (t: Task, id: string, s = state) => (id === NONE ? !t.group_id || !s.groups[t.group_id] || s.groups[t.group_id].deleted : t.group_id === id);
/** Podle data, v rámci dne vysoká priorita nahoře, pak čas. */
export const sorted = (list: Task[]) => [...list].sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || b.priority - a.priority || (a.due_time ?? '99').localeCompare(b.due_time ?? '99') || a.created_at.localeCompare(b.created_at));

// ---- zápis
let onChange = () => {};
export const whenChanged = (f: () => void) => { onChange = f; };
let onCalendar = (_t: Task) => {};
export const whenCalendar = (f: (t: Task) => void) => { onCalendar = f; };
export function putTasks(list: Task[]) {
  const wanted = list.some((t) => t.done_at) ? [] : list.filter((t) => t.calendar && t.due_date && !t.deleted && !state.tasks[t.id]?.calendar);
  const tasks = { ...state.tasks }, dirty = { ...state.dirty };
  const today = iso(new Date()), put = (t: Task): Task => { const o = state.tasks[t.id]; return o && !t.done_at && !t.deleted && t.moves === o.moves && o.due_date && t.due_date && o.due_date <= today && t.due_date > o.due_date && t.due_date > today ? { ...t, moves: o.moves + 1 } : t; }; // odložení se počítá jednou za den
  list.map(put).forEach((t) => { tasks[t.id] = { ...t, updated_at: later(state.tasks[t.id]?.updated_at) }; dirty[t.id] = 'task'; });
  set({ tasks, dirty }); onChange(); wanted.forEach(onCalendar);
}
export const patch = (id: string, p: Partial<Task>) => { const t = state.tasks[id]; if (t) putTasks([moved(t, p)]); };
const moved = (t: Task, p: Partial<Task>): Task => ({ ...t, ...p, ...('group_id' in p && p.group_id === null ? { owner: state.user!.id } : {}) });
export function saveSettings(p: Partial<Settings>) { set({ settings: { ...state.settings, ...p, updated_at: stamp() }, dirty: { ...state.dirty, settings: 'settings' } }); onChange(); }
/** Když člověk opraví název úkolu, zapamatuje si aplikace nová slova pro příští diktování. */
export function learn(was: string, now: string) {
  const old = new Set(norm(was).split(/[^a-z0-9]+/)), had = state.settings.words ?? [], known = new Set(had.map(norm));
  const fresh = (now.match(/\p{L}{4,}/gu) ?? []).filter((w) => !old.has(norm(w)) && !known.has(norm(w)));
  if (fresh.length && old.size > 0) saveSettings({ words: [...had, ...new Set(fresh)].slice(-80) });
}
/** Ručně opravený nový úkol: zapamatuje se věta a jak to mělo dopadnout. Termín ne, ten je pokaždé jiný. */
export function learnFix(veta: string, was: Action, now: Action) {
  const g = (a: Action) => a.group || undefined, same = was.title === now.title && g(was) === g(now) && (was.priority ?? 0) === (now.priority ?? 0); if (same || !now.title || veta.length > 200 || veta.trim().split(/\s+/).length < 2) return;
  const fix = { veta: veta.trim(), ukol: { title: now.title, ...(g(now) ? { group: g(now) } : {}), ...(now.priority ? { priority: now.priority } : {}) } };
  saveSettings({ fixes: [...(state.settings.fixes ?? []).filter((x) => norm(x.veta) !== norm(fix.veta)), fix].slice(-60) });
}
const stems = (x: string) => new Set(norm(x).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !/^(zitra|zejtra|dnes|pondel|uter|stred|ctvrt|pate|patk|sobot|nedel|rano|vecer|odpol|dopol|musim|potreb|udelej|pridej|pripom|ukol|kazd|hodin|skupin|priorit|kalend)/.test(w)).map((w) => w.slice(0, 5)));
/** Nejvýš tři opravy, které s větou opravdu souvisí. */
export function fixesFor(text: string) {
  const w = stems(text); return (state.settings.fixes ?? []).map((f) => ({ f, n: [...stems(f.veta)].filter((x) => w.has(x)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.f);
}
export function addGroup(name: string, kind: Group['kind'] = 'tasks'): string | null {
  const clean = name.trim().slice(0, 60); if (!clean || norm(clean) === 'nezarazene' || norm(clean) === 'souhrn') return null;
  const had = groupsOf().find((g) => norm(g.name) === norm(clean)); if (had) return had.id;
  const before = new Map(groupsOf().map((x) => [x.id, groupHue(x.id)]));
  const g: Group = { id: uuid(), name: clean, owner: state.user!.id, deleted: false, updated_at: stamp(), kind };
  set({ groups: { ...state.groups, [g.id]: g }, members: [...state.members, { group_id: g.id, user_id: g.owner }], dirty: { ...state.dirty, [g.id]: 'group' } });
  const colors: Record<string, number> = {}; for (const x of groupsOf()) if (x.id !== g.id) colors[x.id] = before.get(x.id)!; // dosavadní barvy se novou skupinou nezmění
  saveSettings({ colors: { ...state.settings.colors, ...colors }, order: [...groupsOf().map((x) => x.id).filter((x) => x !== g.id), g.id] }); return g.id;
}
export function editGroup(id: string, p: Partial<Pick<Group, 'name' | 'deleted' | 'kind'>>) {
  const g = state.groups[id]; if (!g) return;
  if (p.deleted && g.kind === 'list') putTasks(items(id).map((t) => ({ ...t, deleted: true }))); else if (p.deleted) putTasks(alive().filter((t) => t.group_id === id).map((t) => moved(t, { group_id: null })));
  set({ groups: { ...state.groups, [id]: { ...g, ...p, updated_at: later(g.updated_at) } }, dirty: { ...state.dirty, [id]: 'group' } }); onChange();
}
export function moveGroup(id: string, by: number) {
  const o = groupsOf().map((g) => g.id), i = o.indexOf(id), j = i + by; if (i < 0 || j < 0 || j >= o.length) return;
  [o[i], o[j]] = [o[j], o[i]]; saveSettings({ order: o });
}
export function draft(p: Partial<Task> & { title: string }): Task {
  const now = stamp(), s = state.settings;
  return { id: uuid(), group_id: null, owner: state.user!.id, note: '', priority: s.priority, due_date: null, due_time: null, remind: s.remind, calendar: false, repeat: null, checklist: [], done_at: null, done_by: null, deleted: false, created_at: now, updated_at: now, moves: 0, ...p, title: p.title.trim().slice(0, 500) };
}
/** Dokončení. U opakovaného úkolu rovnou vznikne další. */
export function finish(t: Task, done: boolean): Task[] {
  const out: Task[] = [{ ...t, done_at: done ? stamp() : null, done_by: done ? state.user!.id : null }];
  if (t.repeat) {
    const today = iso(new Date()); let next = nextDate(t.repeat, t.due_date ?? today);
    while (next < today) next = nextDate(t.repeat, next);
    const id = derived(t.id, t.due_date ?? 'x'), had = state.tasks[id];
    if (done && (!had || had.deleted)) out.push({ ...t, id, due_date: next, done_at: null, done_by: null, deleted: false, moves: 0, checklist: t.checklist.map((c) => ({ ...c, d: false })), created_at: stamp() });
    if (!done && had && !had.done_at) out.push({ ...had, deleted: true });
  }
  return out;
}
export const toggle = (id: string) => { const t = state.tasks[id]; if (t) change(finish(t, !t.done_at), t.done_at ? `Vráceno mezi úkoly: ${t.title}` : `Hotovo: ${t.title}`); };

// ---- vracení změn
export interface Note { text: string; undo: boolean; ask?: { id: string } }
let note: Note | null = null, before: { id: string; was?: Task }[] = []; const noteSubs = new Set<() => void>();
export const useNote = () => useSyncExternalStore((f) => (noteSubs.add(f), () => noteSubs.delete(f)), () => note, () => note);
export function say(text: string, undo = false, ask?: { id: string }) { note = text ? { text, undo, ask } : null; if (!undo) before = []; noteSubs.forEach((f) => f()); }
export const currentNote = () => note;
export function change(list: Task[], text: string) {
  const was = list.map((t) => ({ id: t.id, was: state.tasks[t.id] }));
  putTasks(list); say(text, true); before = was;
}
export function undo(): boolean {
  if (!before.length) return false;
  putTasks(before.map((b) => b.was ?? { ...state.tasks[b.id], deleted: true })); say('Vráceno zpátky.'); return true;
}

// ---- nákupní seznam
/** Přidá položky. Co na seznamu už čeká, nezdvojí, co bylo koupené, vrátí mezi nekoupené. */
export function buy(names: string[], group = shopList()?.id): string {
  const id = group ?? addGroup(groupsOf().some((g) => norm(g.name) === 'nakup') ? 'Nákupní seznam' : 'Nákup', 'list')!, had = items(id), put: Task[] = [], now = Date.now();
  const fresh = [...new Set(names.map((n) => n.trim()).filter(Boolean))].filter((n) => { const old = had.find((t) => norm(t.title) === norm(n)); if (!old) return true; if (old.done_at) put.push({ ...old, done_at: null, done_by: null, created_at: new Date(now).toISOString() }); return false; });
  put.push(...fresh.map((title, i) => draft({ title, group_id: id, remind: null, priority: 2, created_at: new Date(now + i).toISOString() })));
  if (!put.length) { const text = names.length === 1 ? `${names[0]} už na seznamu je.` : 'To všechno už na seznamu je.'; say(text); return text; }
  const text = `Do nákupu: ${put.map((t) => t.title).join(', ')}.`; change(put, text); return text;
}
/** Odškrtne položky podle názvů, i v jiném pádě. */
export function bought(names: string[], group?: string): string {
  const all = group ? items(group).filter((t) => !t.done_at) : toBuy(), found = new Map<string, Task>(), miss: string[] = [];
  for (const n of names) { const { hit } = matchItems(n, all); if (hit.length) hit.forEach((t) => found.set(t.id, t)); else miss.push(n); }
  const list = [...found.values()], no = miss.length ? `Na seznamu není: ${miss.join(', ')}.` : ''; if (!list.length) { say(no || 'Není co odškrtnout.'); return no || 'Není co odškrtnout.'; }
  const text = [`Odškrtnuto: ${list.map((t) => t.title).join(', ')}.`, no].filter(Boolean).join(' '); change(list.map((t) => ({ ...t, done_at: stamp(), done_by: state.user!.id })), text); return text;
}

// ---- odkládané úkoly
export const STUCK = 3;
export const stuck = () => (state.settings.stuck === false ? [] : sorted(active()).filter((t) => t.moves >= STUCK));

// ---- provedení příkazů z hlasu nebo textu
export const numbered = () => sorted(active()).slice(0, 80);
const groupId = (name: string | null | undefined) => { if (!name) return null; return groupsOf().find((g) => norm(g.name) === norm(name))?.id ?? null; };
const okDate = (d?: string | null) => (d && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : undefined);
const okTime = (t?: string | null) => (t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : undefined);
function fields(a: Action, base?: Task): Partial<Task> {
  const p: Partial<Task> = {}, d = okDate(a.date), t = okTime(a.time);
  if (a.title && !base) p.title = a.title; if (a.title && base) p.title = a.title.trim().slice(0, 500) || base.title;
  if (a.note) p.note = base?.note ? base.note + '\n' + a.note : a.note;
  if (a.priority === 1 || a.priority === 2 || a.priority === 3) p.priority = a.priority;
  if (a.group === '') p.group_id = null; else if (groupId(a.group)) p.group_id = groupId(a.group);
  if (d) p.due_date = d;
  if (t) { p.due_time = t; if (!d && !base?.due_date) p.due_date = iso(new Date()); }
  if (a.clear_date) Object.assign(p, { due_date: null, due_time: null, calendar: false, repeat: null });
  if (typeof a.remind === 'number') p.remind = a.remind < 0 ? null : a.remind;
  if (typeof a.calendar === 'boolean') p.calendar = a.calendar && !!(p.due_date ?? base?.due_date);
  if (a.repeat === 'none') p.repeat = null;
  else if (a.repeat && ['daily', 'weekly', 'monthly', 'yearly'].includes(a.repeat)) {
    const r: Repeat = { freq: a.repeat as Repeat['freq'] }, at = d ?? base?.due_date ?? iso(new Date());
    if (r.freq === 'weekly') r.days = (a.repeat_days?.length ? a.repeat_days : [(new Date(at + 'T12:00').getDay() + 6) % 7]).filter((x) => x >= 0 && x < 7);
    if (r.freq === 'monthly') r.day = a.repeat_day && a.repeat_day >= 1 && a.repeat_day <= 31 ? a.repeat_day : +at.slice(8);
    p.repeat = r; if (!d && !base?.due_date) p.due_date = at;
  }
  if (a.checklist?.length) p.checklist = [...(base?.checklist ?? []), ...a.checklist.map((x) => ({ t: x, d: false }))];
  return p;
}
export const preview = (a: Action, group: string | null = null): Task => draft({ group_id: group, ...fields(a), title: a.title || 'Úkol' });
export interface Outcome { kind: 'adds' | 'changed' | 'ask' | 'brief' | 'evening' | 'yes' | 'no' | 'undo' | 'message'; adds: Action[]; text: string }
/** Změny provede hned, nové úkoly vrátí k potvrzení, na smazání se zeptá. */
export function perform(actions: Action[], opts: { keep?: (id: string) => void; list?: Task[]; /** Otevřený nákupní seznam. */ shop?: string } = {}): Outcome {
  const shop = actions.filter((a) => (a.type === 'buy' || a.type === 'bought') && a.checklist?.length);
  if (shop.length) {
    const rest = actions.filter((a) => a.type === 'add' && a.title), names = (k: Action['type']) => shop.filter((a) => a.type === k).flatMap((a) => a.checklist!);
    const text = [names('buy').length ? buy(names('buy'), opts.shop) : '', names('bought').length ? bought(names('bought'), opts.shop) : ''].filter(Boolean).join(' '); return { kind: rest.length ? 'adds' : 'changed', adds: rest, text };
  }
  const list = opts.list ?? numbered(), adds = actions.filter((a) => a.type === 'add' && a.title), first = actions[0], out = (kind: Outcome['kind'], text = ''): Outcome => ({ kind, adds, text });
  const today = iso(new Date()), rows = new Map<string, Task>(), says: string[] = []; let del: Task | null = null, question = '';
  for (const a of actions) {
    if (a.type === 'ask') { question ||= a.question || 'Který úkol myslíte?'; continue; }
    if (!['update', 'done', 'undone', 'delete', 'keep'].includes(a.type)) continue;
    const t0 = list[(a.task ?? 0) - 1], t = t0 && (rows.get(t0.id) ?? state.tasks[t0.id]);
    if (!t) { question ||= 'Takový úkol tu není. Zkuste ho říct jinak.'; continue; }
    if (a.type === 'keep') { opts.keep?.(t.id); says.push('Necháno: ' + t.title); continue; }
    if (a.type === 'delete') { del = t; continue; }
    if (a.type === 'done' || a.type === 'undone') { finish(t, a.type === 'done').forEach((x) => rows.set(x.id, x)); says.push((a.type === 'done' ? 'Hotovo: ' : 'Vráceno mezi úkoly: ') + t.title); continue; }
    if (a.note && t.note && !t.note.includes(a.note)) a.note = `${t.note}\n${a.note}`; // popis se doplňuje, nepřepisuje
    const p = fields(a, t), n = moved(t, p); rows.set(t.id, n);
    if (a.calendar && !n.calendar) { says.push('Do kalendáře jde jen úkol s termínem: ' + t.title); if (Object.keys(p).length === 1) rows.delete(t.id); continue; }
    const what = [p.due_date !== undefined || p.due_time ? whenLabel(n, today) : '', 'group_id' in p ? 'skupina ' + groupName(n.group_id) : '', p.priority ? 'priorita ' + ['', 'nízká', 'střední', 'vysoká'][p.priority] : '', a.calendar ? 'v kalendáři' : '', p.note !== undefined ? 'doplněn popis' : ''].filter(Boolean).join(', ');
    says.push('Změněno: ' + n.title + (what ? ', ' + what : ''));
  }
  if (rows.size) change([...rows.values()], says.join('. ') + '.'); else if (says.length) say(says.join('. ') + '.');
  if (del) { const text = `Opravdu smazat úkol ${(del as Task).title}?`; say(text, false, { id: (del as Task).id }); return out('ask', text); }
  if (question) { say(question); return out('message', question); }
  if (adds.length) return out('adds', says.join('. '));
  if (says.length) return out('changed', says.join('. ') + '.');
  if (first && ['brief', 'evening', 'yes', 'no', 'undo'].includes(first.type)) return out(first.type as Outcome['kind']);
  say('Nerozuměl jsem. Zkuste to říct jinak.'); return out('message', 'Nerozuměl jsem. Zkuste to říct jinak.');
}
export function commitAdds(adds: Action[], group: string | null = null): Task[] {
  if (group && isList(group)) { if (adds.length) buy(adds.flatMap((a) => (a.checklist?.length ? a.checklist : [a.title!])), group); return []; } // z nákupního seznamu, třeba vyfocený lístek
  const made = adds.map((a) => preview(a, group)); if (!made.length) return [];
  change(made, made.length === 1 ? `Přidáno: ${made[0].title}, ${groupName(made[0].group_id)}` : `Přidáno ${tasksWord(made.length)}`); return made;
}
export function answerDelete(yes: boolean) {
  const id = note?.ask?.id, t = id ? state.tasks[id] : null; if (!t) return;
  if (yes) change([{ ...t, deleted: true }], 'Smazáno: ' + t.title); else say('Úkol zůstává, nic se nesmazalo.');
}

// ---- ranní shrnutí a večerní úklid
export function briefing(now = new Date(), forDate = iso(now)) {
  const at = forDate === iso(now) ? now : new Date(forDate + 'T00:00:01'), list = sorted(active()), late = list.filter((t) => bucket(t, at) === 'late'), today = list.filter((t) => bucket(t, at) === 'today');
  const first = today.filter((t) => t.priority === 3), rest = today.filter((t) => t.priority !== 3);
  const head = today.length ? `Dnes máte ${tasksWord(today.length)}${late.length ? ` a ${tasksWord(late.length)} po termínu` : ''}.` : late.length ? `Na dnešek nemáte nic nového, ale ${late.length === 1 ? 'jeden úkol je' : tasksWord(late.length) + (late.length < 5 ? ' jsou' : ' je')} po termínu.` : 'Dnes nemáte v plánu nic.';
  const line = (t: Task) => t.title + (t.due_time ? ' v ' + time(t.due_time) : ''), hi = now.getHours() < 10 ? 'Dobré ráno. ' : '';
  const spoken = hi + head + (first.length ? ' Nejdřív: ' + first.map(line).join(', ') + '.' : '') + (rest.length ? ' Potom: ' + rest.map(line).join(', ') + '.' : '') + (late.length ? ' Po termínu: ' + late.map((t) => t.title).join(', ') + '.' : '');
  return { head, first, rest, late, today, spoken };
}
export const LOOSE = { freq: 'weekly' as const, day: 6, time: '18:00' };
export const loose = () => sorted(active()).filter((t) => !t.due_date);
export const unfinished = (now = new Date()) => sorted(active()).filter((t) => t.due_date && t.due_date <= iso(now));
export const doneThisWeek = (now = new Date()) => {
  const mon = new Date(now); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7)); mon.setHours(0, 0, 0, 0); const days = Array(7).fill(0) as number[];
  alive().forEach((t) => { if (t.done_at) { const d = new Date(t.done_at); if (d >= mon) days[(d.getDay() + 6) % 7]++; } }); return days;
};
export { dateLabel };
