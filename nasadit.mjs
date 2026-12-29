// Nasadí databázi a funkce do Supabase přes jeho API. Spouští GitHub, klíče bere jen z tajných údajů.
import { readFileSync, readdirSync } from 'node:fs';
const ref = readFileSync('src/config.ts', 'utf8').match(/https:\/\/([a-z0-9]+)\.supabase\.co/)[1], key = process.env.SUPABASE_ACCESS_TOKEN?.trim();
if (!key) { console.log('SUPABASE_ACCESS_TOKEN chybí, server se nenasazuje.'); process.exit(0); }
const call = async (what, path, o) => { const r = await fetch(`https://api.supabase.com/v1/projects/${ref}${path}`, { method: 'POST', ...o, headers: { Authorization: `Bearer ${key}`, ...o.headers } }); if (!r.ok) { console.log('CHYBA', what, r.status, (await r.text()).slice(0, 300)); process.exit(1); } console.log('OK    ', what); };
const json = (b) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
await call('databáze', '/database/query', json({ query: readFileSync('supabase/schema.sql', 'utf8') }));
const secrets = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].filter((n) => process.env[n]?.trim()).map((name) => ({ name, value: process.env[name].trim() }));
if (secrets.length === 2) await call('údaje pro Google', '/secrets', json(secrets)); else console.log('ČEKÁ   údaje pro Google');
// Zapomenuté heslo: e-maily posílá Gmail přes heslo aplikace, vestavěné odesílání píše jen členům projektu.
const gmail = process.env.GMAIL_ADDRESS?.trim(), word = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
if (gmail && word) {
  await call('e-maily přes Gmail', '/config/auth', { method: 'PATCH', ...json({ smtp_host: 'smtp.gmail.com', smtp_port: '587', smtp_user: gmail, smtp_pass: word, smtp_admin_email: gmail, smtp_sender_name: 'Úkolix' }) });
  await call('text e-mailu s kódem', '/config/auth', { method: 'PATCH', ...json({ mailer_subjects_recovery: 'Úkolix: kód pro nové heslo', mailer_templates_recovery_content: '<p>Dobrý den,</p><p>kód pro nastavení nového hesla v Úkolixu je:</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p><p>Opište ho do Úkolixu. Platí jednu hodinu. Jestli jste o nové heslo nežádal, e-mail smažte, nic se nezmění.</p>' }) });
  await call('obnova hesla', '/secrets', json([{ name: 'OBNOVA_HESLA', value: 'ano' }]));
} else console.log('ČEKÁ   e-maily pro zapomenuté heslo (GMAIL_ADDRESS a GMAIL_APP_PASSWORD)');
for (const slug of readdirSync('supabase/functions')) { const f = new FormData(); f.append('metadata', JSON.stringify({ name: slug, entrypoint_path: 'index.ts', verify_jwt: false })); f.append('file', new Blob([readFileSync(`supabase/functions/${slug}/index.ts`)], { type: 'application/typescript' }), 'index.ts'); await call(`funkce ${slug}`, `/functions/deploy?slug=${slug}`, { body: f }); }
