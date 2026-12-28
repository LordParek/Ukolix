// Server widgetu běží zvlášť, proto má vlastní výpočet opakování. Tady se hlídá, že dává totéž co aplikace.
import { readFileSync } from 'node:fs'; import { expect, test } from 'vitest'; import { transformWithOxc } from 'vite';
import { nextDate } from '../src/core/dates'; import { derived } from '../src/core/store';
const T = '11111111-0000-4000-8000-000000000001', R = '11111111-0000-4000-8000-000000000002', C = '11111111-0000-4000-8000-000000000003', G = '11111111-0000-4000-8000-000000000004';
type Any = any;
async function server() {
  const src = readFileSync('supabase/functions/widget/index.ts', 'utf8').replace(/^import .*$/m, ''), js = (await transformWithOxc(src, 'w.ts')).code.replace(/export function/g, 'function').replace(/export \{[^}]*\};?/g, '');
  const row = (id: string, p: Any) => ({ id, group_id: null, owner: 'U', title: id.slice(-1), note: '', priority: 2, due_date: '2026-12-28', due_time: null, repeat: null, checklist: [], done_at: null, done_by: null, deleted: false, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...p });
  const db: Any = { widget_keys: [], group_members: [{ group_id: 'g', user_id: 'U' }], groups: [{ id: 'g', name: 'Domov', deleted: false }], tasks: [row(T, { title: 'Koupit', due_time: '09:00' }), row(R, { title: 'Popelnice', repeat: { freq: 'weekly', days: [0] }, checklist: [{ t: 'a', d: true }] }), row(C, { title: 'Cizí', owner: 'X' }), row(G, { title: 'Společný', owner: 'X', group_id: 'g', due_date: null })] };
  class Q { f: Any[] = []; del = false; constructor(public t: string) {} select() { return this; } limit() { return this; } eq(k: string, v: Any) { this.f.push((r: Any) => r[k] === v); return this; } is(k: string, v: Any) { return this.eq(k, v); } gte(k: string, v: Any) { this.f.push((r: Any) => r[k] && r[k] >= v); return this; } in(k: string, v: Any[]) { this.f.push((r: Any) => v.includes(r[k])); return this; } delete() { this.del = true; return this; }
    get rows() { return db[this.t].filter((r: Any) => this.f.every((f) => f(r))); } maybeSingle() { return Promise.resolve({ data: this.rows[0] ?? null, error: null }); } insert(o: Any) { db[this.t].push(o); return Promise.resolve({ error: null }); } upsert(l: Any[]) { for (const o of l) { const i = db[this.t].findIndex((r: Any) => r.id === o.id); if (i < 0) db[this.t].push(o); else db[this.t][i] = o; } return Promise.resolve({ error: null }); }
    then(ok: Any) { const d = this.rows; if (this.del) db[this.t] = db[this.t].filter((r: Any) => !d.includes(r)); return Promise.resolve({ data: d, error: null }).then(ok); } }
  let handler: Any; const create = () => ({ from: (t: string) => new Q(t), auth: { getUser: async (t: string) => ({ data: { user: t === 'dobry' ? { id: 'U' } : null } }) } });
  const f = new Function('createClient', 'Deno', js + ';return {nextDate,nextId}')(create, { env: { get: () => 'x' }, serve: (h: Any) => { handler = h; } });
  const post = async (b: Any, token = '') => { const r = await handler(new Request('https://x', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(b) })); return { s: r.status, j: await r.json() }; };
  return { f, db, post };
}
test('opakování a id počítá stejně jako aplikace', async () => {
  const { f } = await server(); const rules = [{ freq: 'daily' }, { freq: 'weekly', days: [0, 3] }, { freq: 'weekly' }, { freq: 'monthly', day: 31 }, { freq: 'monthly' }, { freq: 'yearly' }] as Any[];
  for (const r of rules) for (let i = 0; i < 800; i += 7) { const d = new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10); expect(f.nextDate(r, d), JSON.stringify(r) + d).toBe(nextDate(r, d)); }
  expect(f.nextDate({ freq: 'yearly' }, '2028-02-29')).toBe(nextDate({ freq: 'yearly' }, '2028-02-29')); expect(f.nextId(T, '2026-12-28')).toBe(derived(T, '2026-12-28'));
});
test('klíč: vydá ho jen přihlášenému, vidí jen svoje a společné, odškrtne a vrátí', async () => {
  const { db, post } = await server(); expect((await post({ typ: 'klic' }, 'spatny')).s).toBe(401); expect((await post({ klic: 'f'.repeat(64) })).s).toBe(401);
  const klic = (await post({ typ: 'klic' }, 'dobry')).j.klic; expect(JSON.stringify(db.widget_keys)).not.toContain(klic);
  const base = { klic, den: '2026-12-28', od: '2020-01-01T00:00:00Z' }, names = (r: Any) => r.j.ukoly.map((t: Any) => t.title + (t.done ? '+' : ''));
  expect(names(await post(base))).toEqual(['Koupit', 'Popelnice', 'Společný']);
  expect(names(await post({ ...base, hotovo: [T, C] }))).toEqual(['Popelnice', 'Společný', 'Koupit+']); expect(db.tasks.find((t: Any) => t.id === C).done_at).toBeNull();
  await post({ ...base, hotovo: [R] }); await post({ ...base, hotovo: [R] }); const next = db.tasks.filter((t: Any) => t.title === 'Popelnice' && !t.done_at); expect(next).toHaveLength(1); expect(next[0]).toMatchObject({ id: derived(R, '2026-12-28'), due_date: '2027-01-04', checklist: [{ t: 'a', d: false }] });
  await post({ ...base, zpet: [R, T] }); expect(db.tasks.filter((t: Any) => t.title === 'Popelnice' && !t.deleted)).toHaveLength(1); expect(db.tasks.find((t: Any) => t.id === T).done_at).toBeNull();
  await post({ klic, typ: 'zrusit' }); expect((await post(base)).s).toBe(401);
});
