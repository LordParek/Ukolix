import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, expect, test } from 'vitest';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', C = '00000000-0000-0000-0000-00000000000c';
const G = '10000000-0000-0000-0000-000000000001', T = '20000000-0000-0000-0000-000000000001', S = '20000000-0000-0000-0000-000000000002';
let db: PGlite;
async function as<R = any>(who: string, sql: string): Promise<R[]> {
  await db.exec(`set role authenticated; set test.uid = '${who}';`);
  try { return (await db.query<R>(sql)).rows; } finally { await db.exec('reset role'); }
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to authenticated; grant usage on schema public to authenticated, anon; grant execute on function auth.uid() to authenticated;
    create publication supabase_realtime;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}');`);
  const schema = readFileSync('supabase/schema.sql', 'utf8');
  await db.exec(schema); await db.exec(schema);
});
const task = (id: string, group: string | null, owner: string, title: string, at = 'now()') =>
  `insert into public.tasks(id, group_id, owner, title, updated_at) values ('${id}', ${group ? `'${group}'` : 'null'}, '${owner}', '${title}', ${at})
   on conflict (id) do update set title = excluded.title, group_id = excluded.group_id, owner = excluded.owner, updated_at = excluded.updated_at`;

test('soukromé úkoly nikdo jiný nevidí ani nezmění', async () => {
  await as(A, `insert into groups(id, name, owner) values ('${G}', 'Domov', '${A}')`);
  await as(A, task(T, G, A, 'Zaplatit nájem')); await as(A, task(S, null, A, 'Dárek'));
  expect(await as(A, 'select * from tasks')).toHaveLength(2);
  expect(await as(B, 'select * from tasks')).toHaveLength(0);
  expect(await as(B, 'select * from groups')).toHaveLength(0);
  await expect(as(B, task('20000000-0000-0000-0000-000000000009', G, B, 'Vetřelec'))).rejects.toThrow();
  await expect(as(B, `select create_invite('${G}')`)).rejects.toThrow();
  await expect(as(B, `insert into group_members values ('${G}', '${B}')`)).rejects.toThrow();
  await expect(as(B, 'select * from group_invites')).rejects.toThrow();
});
test('po pozvánce vidí druhý jen sdílenou skupinu a může v ní pracovat', async () => {
  const [{ create_invite: code }] = await as(A, `select create_invite('${G}')`);
  expect(code).toMatch(/^[A-Z2-9]{10}$/);
  await expect(as(B, `select accept_invite('XXXX')`)).rejects.toThrow(/neplatí/);
  await as(B, `select accept_invite('${code.toLowerCase()}')`);
  expect((await as(B, 'select title from tasks')).map((t) => t.title)).toEqual(['Zaplatit nájem']);
  await as(B, `update tasks set done_at = now(), done_by = '${B}', updated_at = now() where id = '${T}'`);
  expect((await as(A, `select done_by from tasks where id = '${T}'`))[0].done_by).toBe(B);
  expect(await as(C, 'select * from tasks')).toHaveLength(0);
});
test('úkol jde vytáhnout ze sdílené skupiny jen k sobě', async () => {
  await expect(as(B, `update tasks set group_id = null, updated_at = now() where id = '${T}'`)).rejects.toThrow();
  await as(B, `update tasks set group_id = null, owner = '${B}', updated_at = now() where id = '${T}'`);
  expect(await as(A, `select * from tasks where id = '${T}'`)).toHaveLength(0);
});
test('starší změna nepřepíše novější', async () => {
  await as(A, task(S, null, A, 'Stará verze', "now() - interval '1 day'"));
  expect((await as(A, `select title from tasks where id = '${S}'`))[0].title).toBe('Dárek');
});
test('sdílenou skupinu smaže jen vlastník, druhý může odejít', async () => {
  await expect(as(B, `update groups set deleted = true, updated_at = now() where id = '${G}'`)).rejects.toThrow(/založil/);
  await as(B, `update groups set name = 'Doma', updated_at = now() where id = '${G}'`);
  await as(B, `insert into groups(id, name, owner, updated_at) values ('${G}', 'Doma 2', '${A}', now()) on conflict (id) do update set name = excluded.name, updated_at = excluded.updated_at`);
  await as(B, `delete from group_members where group_id = '${G}' and user_id = '${B}'`);
  expect(await as(B, 'select * from groups')).toHaveLength(0);
  expect((await as(A, 'select name from groups'))[0].name).toBe('Doma 2');
});

test('klíče ke kalendáři nepřečte nikdo z aplikace', async () => {
  await db.exec(`insert into calendar_links(id, google_token, ics_key) values ('${A}', 'tajne', 'k')`);
  for (const sql of ['select * from widget_keys', 'select * from calendar_links', `update calendar_links set ics_key = 'x'`, `insert into calendar_links(id) values ('${B}')`]) await expect(as(A, sql)).rejects.toThrow(/permission denied/);
  await db.exec('set role anon'); await expect(db.query('select * from calendar_links')).rejects.toThrow(/permission denied/); await db.exec('reset role');
});
