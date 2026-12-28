// Dvě zařízení proti skutečnému schématu databáze (PGlite místo Supabase).
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, expect, test, vi } from 'vitest';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
let pg: PGlite, net = true, queue = Promise.resolve<any>(null);
const lit = (v: any): string => v === null || v === undefined ? 'null' : typeof v === 'object' ? `'${JSON.stringify(v).replace(/'/g, "''")}'` : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const run = (uid: string, sql: string) => (queue = queue.catch(() => {}).then(async () => { if (!net) return { data: null, error: { message: 'fetch failed' } }; await pg.exec(`set role authenticated; set test.uid = '${uid}'`); try { const r = await pg.query<any>(sql); return { data: r.rows.map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v instanceof Date ? (k === 'due_date' ? v.toISOString().slice(0, 10) : v.toISOString().replace('Z', '+00:00')) : v]))), error: null }; } catch (e) { return { data: null, error: { message: (e as Error).message } }; } finally { await pg.exec('reset role'); } }));
function client(uid: string) {
  return { from: (table: string) => ({
    upsert: (rows: any) => { const list = Array.isArray(rows) ? rows : [rows], keys = Object.keys(list[0]); return run(uid, `insert into public.${table}(${keys}) values ${list.map((r) => `(${keys.map((k) => lit(r[k]))})`)} on conflict (id) do update set ${keys.map((k) => `${k} = excluded.${k}`)}`); },
    select: () => { const w: string[] = []; const q: any = { eq: (k: string, v: any) => (w.push(`${k} = ${lit(v)}`), q), or: () => q, order: () => q, range: () => q, maybeSingle: async () => { const r = await q; return { ...r, data: r.data?.[0] ?? null }; }, then: (ok: any, no: any) => run(uid, `select * from public.${table} ${w.length ? 'where ' + w.join(' and ') : ''}`).then(ok, no) }; return q; } }),
    rpc: async (f: string, a: any) => { const r = await run(uid, `select ${f}(${Object.values(a).map(lit)}) as r`); return { ...r, data: r.data?.[0]?.r }; } };
}
let who = A;
vi.mock('@supabase/supabase-js', () => ({ createClient: () => client(who) }));
vi.mock('../src/config', () => ({ CLOUD: true, SUPABASE_URL: 'x', SUPABASE_KEY: 'x' }));
async function device(uid: string) {
  who = uid; vi.resetModules(); const mem: Record<string, string> = {}; (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
  const store = await import('../src/core/store'), sync = await import('../src/core/sync'); store.open({ id: uid, email: '' }); return { ...store, ...sync, titles: () => store.active().map((t) => t.title).sort() };
}
beforeAll(async () => {
  pg = new PGlite(); await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$; grant usage on schema auth, public to authenticated; insert into auth.users values ('${A}'), ('${B}');`);
  await pg.exec(readFileSync('supabase/schema.sql', 'utf8'));
});
const settle = async (d: any) => { await d.sync(); await d.sync(); };

test('mobil, počítač a přítelkyně', async () => {
  const phone = await device(A), pc = await device(A), her = await device(B);
  const home = phone.addGroup('Domov')!; phone.commitAdds([{ type: 'add', title: 'Koupit mléko', group: 'Domov' }, { type: 'add', title: 'Dárek pro ni' }]);
  await settle(phone); await settle(pc);
  expect(pc.titles()).toEqual(['Dárek pro ni', 'Koupit mléko']); expect(pc.groupsOf().map((g) => g.name)).toEqual(['Domov']); expect(Object.keys(phone.get().dirty)).toEqual([]);
  // sdílení: vidí jen skupinu Domov
  await settle(her); expect(her.titles()).toEqual([]); await her.join(await phone.invite(home)); await settle(her); expect(her.titles()).toEqual(['Koupit mléko']);
  const milk = her.active()[0]; her.toggle(milk.id); await settle(her); await settle(phone); expect(phone.titles()).toEqual(['Dárek pro ni']); expect(phone.get().tasks[milk.id].done_by).toBe(B);
  // bez signálu: změny počkají a neztratí se
  net = false; phone.commitAdds([{ type: 'add', title: 'Ze sklepa' }]); const gift = phone.active().find((t) => t.title === 'Dárek pro ni')!; phone.patch(gift.id, { title: 'Dárek: náušnice' }); await settle(phone); expect(phone.titles()).toContain('Ze sklepa'); expect(phone.get().online).toBe(false);
  net = true; await settle(phone); await settle(pc); expect(pc.titles()).toEqual(['Dárek: náušnice', 'Ze sklepa']);
  // starší změna z druhého zařízení nepřepíše novější
  net = false; pc.patch(gift.id, { title: 'Stará úprava' }); await new Promise((r) => setTimeout(r, 15)); net = true; phone.patch(gift.id, { title: 'Nová úprava' }); await settle(phone); await settle(pc); expect(pc.titles()).toContain('Nová úprava');
  // opakovaný úkol dokončený na obou zařízeních nevznikne dvakrát
  phone.commitAdds([{ type: 'add', title: 'Vynést koš', group: 'Domov', date: '2099-01-06', repeat: 'weekly', repeat_days: [1] }]); await settle(phone); await settle(her); const bin = phone.active().find((t) => t.title === 'Vynést koš')!;
  phone.toggle(bin.id); her.toggle(bin.id); await settle(phone); await settle(her); await settle(phone); expect(phone.active().filter((t) => t.title === 'Vynést koš').map((t) => t.due_date)).toEqual(['2099-01-13']);
  // smazání skupiny: moje úkoly zůstanou mně
  phone.editGroup(home, { deleted: true }); await settle(phone); await settle(phone); await settle(her); expect(her.titles()).toEqual([]); expect(phone.titles()).toContain('Vynést koš'); expect(phone.groupsOf()).toEqual([]);
});
