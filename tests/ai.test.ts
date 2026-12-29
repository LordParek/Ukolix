// Napojení pro asistenty: protokol, práva a stejné opakování jako v aplikaci.
import { readFileSync } from 'node:fs'; import { beforeEach, expect, test } from 'vitest'; import { transformWithOxc } from 'vite';
import { addDays, iso, nextDate, weekday } from '../src/core/dates'; import { derived } from '../src/core/store';
type Any = any; const id = (n: number) => `11111111-0000-4000-8000-00000000000${n}`, today = iso(new Date());
export async function server() {
  const src = readFileSync('supabase/functions/ai/index.ts', 'utf8').replace(/^import .*$/m, ''), js = (await transformWithOxc(src, 'a.ts')).code.replace(/export function/g, 'function').replace(/export \{[^}]*\};?/g, '');
  const row = (n: number, title: string, p: Any = {}) => ({ id: id(n), group_id: null, owner: 'U', title, note: '', priority: 2, due_date: today, due_time: null, remind: 60, calendar: false, repeat: null, checklist: [], done_at: null, done_by: null, deleted: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...p });
  const db: Any = { ai_keys: [], user_settings: [{ id: 'U', data: { remind: 30, priority: 1 } }], group_members: [{ group_id: 'g', user_id: 'U' }], groups: [{ id: 'g', name: 'Práce', deleted: false }, { id: 'x', name: 'Cizí skupina', deleted: false }],
    tasks: [row(1, 'Koupit chleba'), row(2, 'Popelnice', { repeat: { freq: 'weekly', days: [weekday(today)] }, checklist: [{ t: 'a', d: true }] }), row(3, 'Tajné', { owner: 'X' }), row(4, 'Společný', { owner: 'X', group_id: 'g', due_date: null }), row(5, 'Cizí skupinový', { group_id: 'x' })] };
  class Q { f: Any[] = []; act = ''; val: Any; constructor(public t: string) {} select() { return this; } limit() { return this; } eq(k: string, v: Any) { this.f.push((r: Any) => r[k] === v); return this; } is(k: string, v: Any) { return this.eq(k, v); } gte(k: string, v: Any) { this.f.push((r: Any) => r[k] && r[k] >= v); return this; } in(k: string, v: Any[]) { this.f.push((r: Any) => v.includes(r[k])); return this; } delete() { this.act = 'd'; return this; } update(v: Any) { this.act = 'u'; this.val = v; return this; }
    get rows() { return db[this.t].filter((r: Any) => this.f.every((f) => f(r))); } maybeSingle() { return Promise.resolve({ data: this.rows[0] ?? null, error: null }); } insert(o: Any) { db[this.t].push(o); return Promise.resolve({ error: null }); } upsert(l: Any[]) { for (const o of l) { const i = db[this.t].findIndex((r: Any) => r.id === o.id); if (i < 0) db[this.t].push(o); else db[this.t][i] = o; } return Promise.resolve({ error: null }); }
    then(ok: Any) { const d = this.rows; if (this.act === 'd') db[this.t] = db[this.t].filter((r: Any) => !d.includes(r)); if (this.act === 'u') d.forEach((r: Any) => Object.assign(r, this.val)); return Promise.resolve({ data: d, error: null }).then(ok); } }
  let handler: Any; const create = () => ({ from: (t: string) => new Q(t), auth: { getUser: async (t: string) => ({ data: { user: t === 'dobry' ? { id: 'U' } : null } }) } });
  const f = new Function('createClient', 'Deno', js + ';return {nextDate,nextId}')(create, { env: { get: () => 'x' }, serve: (h: Any) => { handler = h; } });
  return { f, db, handler };
}
let s: Any, klic = '';
const post = async (path: string, b: Any, token = '') => { const r = await s.handler(new Request('https://x/ai' + path, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(b) })), t = await r.text(); return { s: r.status, j: t ? JSON.parse(t) : null }; };
const rpc = async (method: string, params?: Any) => (await post('/' + klic, { jsonrpc: '2.0', id: 1, method, params })).j;
const tool = async (name: string, args: Any = {}) => { const r = (await rpc('tools/call', { name, arguments: args })).result; return { bad: !!r.isError, text: r.content[0].text as string }; };
const list = async (a: Any = {}) => JSON.parse((await tool('seznam_ukolu', a)).text), titles = async (a: Any = {}) => (await list(a)).ukoly.map((t: Any) => t.nazev).sort();
beforeEach(async () => { s = await server(); klic = (await post('', { typ: 'novy' }, 'dobry')).j.klic; });

test('adresu vytvoří jen přihlášený, ukládá se otisk a nová zruší starou', async () => {
  expect((await post('', { typ: 'novy' }, 'spatny')).s).toBe(401); expect(klic).toMatch(/^[0-9a-f]{64}$/); expect(JSON.stringify(s.db.ai_keys)).not.toContain(klic);
  expect((await post('/' + '0'.repeat(64), { jsonrpc: '2.0', id: 1, method: 'ping' })).s).toBe(404);
  expect((await post('', { typ: 'stav' }, 'dobry')).j).toEqual({ ma: true, pouzito: null }); await rpc('ping'); expect((await post('', { typ: 'stav' }, 'dobry')).j.pouzito).toBeTruthy();
  const old = klic; klic = (await post('', { typ: 'novy' }, 'dobry')).j.klic; expect((await post('/' + old, { jsonrpc: '2.0', id: 1, method: 'ping' })).s).toBe(404); expect((await rpc('ping')).result).toEqual({});
  await post('', { typ: 'zrusit' }, 'dobry'); expect((await post('/' + klic, { jsonrpc: '2.0', id: 1, method: 'ping' })).s).toBe(404);
});
test('protokol: přivítání, oznámení, neznámé věci', async () => {
  expect((await rpc('initialize', { protocolVersion: '2025-11-25' })).result.protocolVersion).toBe('2025-11-25'); expect((await rpc('initialize', { protocolVersion: '2099-01-01' })).result.protocolVersion).toBe('2025-06-18');
  expect((await post('/' + klic, { jsonrpc: '2.0', method: 'notifications/initialized' })).s).toBe(202); expect((await rpc('server/discover')).error.code).toBe(-32601); expect((await rpc('tools/call', { name: 'nic' })).error.code).toBe(-32602);
  expect((await s.handler(new Request('https://x/ai/' + klic))).status).toBe(405); expect((await rpc('tools/list')).result.tools).toHaveLength(6);
});
test('vidí a mění jen svoje a společné', async () => {
  expect(await titles()).toEqual(['Koupit chleba', 'Popelnice', 'Společný']);
  for (const n of [3, 5]) for (const t of ['upravit_ukol', 'dokoncit_ukol', 'smazat_ukol', 'vratit_ukol']) expect((await tool(t, { id: id(n), nazev: 'x' })).bad).toBe(true);
  expect(s.db.tasks.filter((t: Any) => t.updated_at > '2026-06')).toHaveLength(0); expect((await tool('pridat_ukol', { nazev: 'a', skupina: 'Cizí skupina' })).bad).toBe(true);
  expect(await titles({ skupina: 'prace' })).toEqual(['Společný']); expect(await titles({ hledat: 'CHLEB' })).toEqual(['Koupit chleba']); expect(await titles({ do: addDays(today, -1) })).toEqual([]);
});
test('přidá podle nastavení, upraví jen řečené', async () => {
  await tool('pridat_ukol', { nazev: ' Zavolat ', skupina: 'práce', datum: '2027-02-03', cas: '9:05', kontrolni_seznam: ['a', ' '] }); const t = s.db.tasks.at(-1);
  expect(t).toMatchObject({ title: 'Zavolat', group_id: 'g', owner: 'U', due_date: '2027-02-03', due_time: '09:05', remind: 30, priority: 1, checklist: [{ t: 'a', d: false }], calendar: false });
  await tool('upravit_ukol', { id: t.id, priorita: 'vysoká', pripomenout_minut: -1 }); expect(s.db.tasks.at(-1)).toMatchObject({ title: 'Zavolat', priority: 3, remind: null, due_time: '09:05' });
  await tool('upravit_ukol', { id: t.id, datum: '' }); expect(s.db.tasks.at(-1)).toMatchObject({ due_date: null, due_time: null });
  for (const bad of [{ datum: '2027-02-30' }, { cas: '25:00' }, { priorita: 'x' }, { opakovani: 'x' }, { nazev: ' ' }, { skupina: 'Nic' }, {}]) expect((await tool('upravit_ukol', { id: t.id, ...bad })).bad, JSON.stringify(bad)).toBe(true);
  await tool('pridat_ukol', { nazev: 'Koš', opakovani: 'tydne', opakovat_dny: [3, 0, 9] }); expect(s.db.tasks.at(-1).repeat).toEqual({ freq: 'weekly', days: [0, 3] }); expect([0, 3]).toContain(weekday(s.db.tasks.at(-1).due_date));
});
test('dokončení, další opakování, vrácení a smazání', async () => {
  await tool('dokoncit_ukol', { id: id(2) }); await tool('dokoncit_ukol', { id: id(2) }); const next = s.db.tasks.filter((t: Any) => t.title === 'Popelnice' && !t.done_at);
  expect(next).toHaveLength(1); expect(next[0]).toMatchObject({ id: derived(id(2), today), due_date: addDays(today, 7), checklist: [{ t: 'a', d: false }] }); expect(await titles({ stav: 'hotove' })).toEqual(['Popelnice']);
  await tool('vratit_ukol', { id: id(2) }); expect(s.db.tasks.filter((t: Any) => t.title === 'Popelnice' && !t.deleted)).toHaveLength(1);
  await tool('smazat_ukol', { id: id(1) }); expect(await titles()).toEqual(['Popelnice', 'Společný']);
  for (const r of [{ freq: 'daily' }, { freq: 'weekly', days: [0, 3] }, { freq: 'monthly', day: 31 }, { freq: 'monthly' }, { freq: 'yearly' }] as Any[]) for (let i = 0; i < 800; i += 7) { const d = addDays('2026-12-28', i); expect(s.f.nextDate(r, d)).toBe(nextDate(r, d)); }
});
