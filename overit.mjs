// Zkontroluje, že je Supabase připravené: node overit.mjs
import { readFileSync } from 'node:fs';
const c = readFileSync('src/config.ts', 'utf8'), url = c.match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0], key = c.match(/sb_publishable_[\w-]+/)[0], h = { apikey: key };
let bad = 0; const say = (ok, t) => { console.log(ok ? 'OK    ' : 'CHYBA ', t); if (!ok) bad++; };
const get = async (p, o = {}) => { const r = await fetch(url + p, { ...o, headers: { ...h, ...o.headers } }), t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch { /* text */ } return { s: r.status, j, t: t.slice(0, 160) }; };
const a = await get('/auth/v1/settings'); say(a.s === 200, `klíč platí (${a.s})`);
say(a.j.mailer_autoconfirm === true, 'potvrzování e-mailem je vypnuté'); console.log('       nové účty povolené:', a.j.disable_signup === false);
for (const t of ['profiles', 'user_settings', 'groups', 'group_members', 'group_invites', 'tasks', ...(process.env.SUPABASE_ACCESS_TOKEN ? ['calendar_links', 'widget_keys', 'ai_keys'] : [])]) { const r = await get(`/rest/v1/${t}?select=*&limit=1`); say(r.j.code === '42501', `tabulka ${t} existuje a bez přihlášení je zavřená (${r.s} ${r.j.code ?? ''})`); }
const i = await get('/rest/v1/rpc/create_invite', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"g":"00000000-0000-0000-0000-000000000000"}' }); say(i.j.code === '42501', `pozvánky bez přihlášení nejdou (${i.s} ${i.j.code ?? ''})`);
const f = await get('/functions/v1/porozumet', { method: 'OPTIONS' }); console.log(f.s === 200 ? 'OK     ' : 'ČEKÁ   ', `funkce porozumet (${f.s} ${f.t.slice(0, 40)})`);
const k = await get('/functions/v1/kalendar', { method: 'OPTIONS' }); console.log(k.s === 200 ? 'OK     ' : 'ČEKÁ   ', `funkce kalendar (${k.s} ${k.t.slice(0, 40)})`);
const w = await get('/functions/v1/widget', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ klic: '0'.repeat(64) }) }); console.log(w.s === 401 ? 'OK     ' : 'ČEKÁ   ', `funkce widget odmítá cizí klíč (${w.s})`);
const n = await get('/functions/v1/ai/' + '0'.repeat(64), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); console.log(n.s === 404 && /Neplatná/.test(n.t) ? 'OK     ' : 'ČEKÁ   ', `funkce ai odmítá cizí adresu (${n.s})`);
process.exit(bad ? 1 : 0);
