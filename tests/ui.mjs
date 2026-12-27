// Proklikání aplikace v prohlížeči: node tests/ui.mjs (po VITE_LOCAL=1 npm run build)
import { createRequire } from 'node:module';
import { createServer } from 'node:http'; import { readFileSync, existsSync, mkdirSync } from 'node:fs'; import { extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = createServer((q, r) => { const f = 'dist' + (q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0]); if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(4173);
const out = process.env.SHOTS ?? '/tmp/shots'; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }); let bad = 0; const errors = [];
const ok = (n, c) => { console.log(c ? 'ok  ' : 'CHYBA', n); if (!c) bad++; };
const NOW = new Date('2026-12-28T14:30:00+01:00');
async function fresh(o) { const c = await b.newContext({ timezoneId: 'Europe/Prague', locale: 'cs-CZ', permissions: ['microphone'], ...o }), p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => m.type() === 'error' && !/404|manifest/.test(m.text()) && errors.push(m.text())); await p.clock.install({ time: NOW }); await p.goto('http://localhost:4173/'); return p; }
const box = 'Napsat úkol nebo příkaz';
async function type(p, t) { await p.getByLabel(box).fill(t); await p.getByLabel(box).press('Enter'); await p.waitForTimeout(80); await p.clock.runFor(200); }
const toast = (p) => p.getByRole('status').first().innerText();
for (const [name, o] of [['mobil', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['pc', { viewport: { width: 1280, height: 900 } }]]) {
  console.log('---', name); const p = await fresh(o), pc = name === 'pc';
  await p.screenshot({ path: `${out}/${name}-0.png` });
  if (pc) for (const g of ['Práce', 'Domov', 'Pošta']) { await p.getByRole('button', { name: 'Nová skupina' }).click(); await p.getByLabel('Název nové skupiny').fill(g); await p.keyboard.press('Enter'); }
  else { await p.getByLabel('Skupiny, pořadí a sdílení').click(); for (const g of ['Práce', 'Domov', 'Pošta']) { await p.getByLabel('Název nové skupiny').fill(g); await p.keyboard.press('Enter'); } await p.getByLabel('Posunout Domov výš').click(); await p.screenshot({ path: `${out}/${name}-skupiny.png` }); await p.getByRole('button', { name: 'Hotovo', exact: true }).click(); }
  await type(p, 'Zavolat instalatérovi, domov, vysoká priorita, dnes v 15:30'); ok('přidání s údaji', (await toast(p)).includes('Přidáno: Zavolat instalatérovi, Domov'));
  await type(p, 'Koupit mléko, zavolat mámě zítra v pět a zaplatit elektřinu, domov'); ok('víc úkolů', (await toast(p)).includes('Přidáno 3 úkoly'));
  await type(p, 'Vynést koš každé úterý v sedm večer, domov'); await type(p, 'Poslat podklady kolegovi dnes v 17, práce'); await type(p, 'Připravit prezentaci v pátek v deset, práce, vysoká priorita'); await type(p, 'Protřídit e-maily, práce, nízká priorita'); await type(p, 'Zabalit balík dnes ve 13:00, pošta, vysoká priorita');
  await p.screenshot({ path: `${out}/${name}-1.png` });
  if (pc) { await p.getByRole('button', { name: 'Souhrn' }).click(); await p.screenshot({ path: `${out}/${name}-souhrn.png` }); }
  ok('po termínu', await p.getByRole('heading', { name: 'Po termínu' }).isVisible());
  await type(p, 'přesuň instalatéra na pátek a označ podklady jako hotové'); const m = await toast(p); ok('dva příkazy: ' + m, m.includes('pá 1. 1. 15:30') && m.includes('Hotovo: Poslat podklady'));
  await type(p, 'ne, vrátit'); ok('vrácení', (await toast(p)).includes('Vráceno'));
  await type(p, 'smaž elektřinu'); ok('dotaz na smazání', (await toast(p)).includes('Opravdu smazat')); await type(p, 'ne'); ok('nesmazáno', (await toast(p)).includes('zůstává'));
  await type(p, 'smaž elektřinu'); await p.getByRole('status').getByRole('button', { name: 'Ano' }).click(); ok('smazáno', (await toast(p)).includes('Smazáno: Zaplatit elektřinu'));
  await p.getByRole('checkbox', { name: 'Hotovo: Vynést koš' }).first().click(); ok('opakovaný vytvoří další', (await p.getByText('Vynést koš').count()) >= 1 && (await p.evaluate(() => Object.values(JSON.parse(localStorage['ukolix:mistni']).tasks).filter((t) => t.title === 'Vynést koš').map((t) => t.due_date).sort().join())) === '2026-12-29,2027-01-05');
  await p.getByText('Zavolat instalatérovi').first().click(); await p.getByLabel('Popis úkolu').fill('Kape baterie'); await p.getByLabel('Přidat položku').fill('Najít číslo'); await p.keyboard.press('Enter'); await p.getByRole('switch', { name: 'Opakovaný úkol' }).click(); await p.getByLabel('čtvrtek').click(); await p.screenshot({ path: `${out}/${name}-detail.png`, fullPage: false });
  await p.getByRole('button', { name: 'Měsíčně' }).click(); await p.getByLabel('Skupina').selectOption({ label: 'Práce' }); await p.getByRole('button', { name: 'Zpět' }).click();
  ok('detail se uložil', await p.evaluate(() => { const s = JSON.parse(localStorage['ukolix:mistni']), t = Object.values(s.tasks).find((t) => t.title === 'Zavolat instalatérovi'); return t.note === 'Kape baterie' && t.checklist.length === 1 && t.repeat.freq === 'monthly' && s.groups[t.group_id].name === 'Práce'; }));
  await type(p, 'co mám dnes v plánu'); ok('shrnutí', await p.getByText(/Dnes máte 2 úkoly a 1 úkol po termínu/).isVisible()); await p.screenshot({ path: `${out}/${name}-rano.png` }); await p.getByRole('button', { name: 'Zavřít', exact: true }).last().click();
  await type(p, 'večerní úklid'); ok('úklid začíná prošvihnutým', await p.getByRole('heading', { name: 'Zabalit balík' }).isVisible()); await p.screenshot({ path: `${out}/${name}-vecer.png` });
  const ans = async (t) => { await p.getByLabel('Odpověď').fill(t); await p.getByLabel('Odpověď').press('Enter'); await p.waitForTimeout(80); };
  await ans('zítra'); ok('úklid: zítra', await p.getByRole('heading', { name: 'Zavolat instalatérovi' }).last().isVisible()); await ans('smaž'); ok('úklid se ptá na smazání', await p.getByText('Opravdu smazat').last().isVisible()); await ans('ne'); await ans('nech to být'); await ans('všechno na zítra'); ok('uklizeno', await p.getByText('dnešek máte uklizený').isVisible()); await p.getByRole('button', { name: 'Zavřít', exact: true }).last().click();
  await p.getByRole('button', { name: 'Diktovat' }).click(); await p.waitForTimeout(300); ok('diktování poslouchá', await p.getByText('Poslouchám').isVisible()); await p.screenshot({ path: `${out}/${name}-diktovani.png` }); await p.getByRole('button', { name: 'Zavřít', exact: true }).last().click();
  await p.getByRole('button', { name: 'Nastavení' }).click(); await p.getByRole('button', { name: 'Tmavý' }).click(); await p.screenshot({ path: `${out}/${name}-nastaveni.png` }); await p.getByRole('button', { name: 'Hotovo', exact: true }).click(); await p.screenshot({ path: `${out}/${name}-tmavy.png` });
  if (!pc) { await p.getByRole('group', { name: 'Co zobrazit' }).getByRole('button', { name: 'Práce' }).click(); await p.getByRole('button', { name: 'Nástěnka' }).click(); await p.screenshot({ path: `${out}/${name}-nastenka.png` }); await p.getByRole('button', { name: 'Seznam' }).click();
    await p.locator('.task').filter({ hasText: 'Protřídit' }).scrollIntoViewIfNeeded(); const r = await p.locator('.task').filter({ hasText: 'Protřídit' }).boundingBox(), c = await p.context().newCDPSession(p), y = r.y + 25, t = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await t('touchStart', 300); for (let x = 290; x > 150; x -= 20) await t('touchMove', x); await p.screenshot({ path: `${out}/${name}-gesto.png` }); await t('touchEnd'); await p.waitForTimeout(80); ok('přejetí doleva odloží', (await toast(p)).includes('Odloženo na zítra: Protřídit')); }
  await p.getByRole('button', { name: 'Historie' }).click(); await p.screenshot({ path: `${out}/${name}-historie.png` }); await p.getByLabel('Hledat ve všech úkolech').fill('kape'); ok('hledání v popisu', await p.getByText('Zavolat instalatérovi').last().isVisible());
  await p.reload(); ok('po znovuotevření úkoly zůstaly', await p.getByText('Zabalit balík').first().isVisible());
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok('nic nepřetéká do stran', over <= 0); await p.context().close();
}
await b.close(); srv.close(); if (errors.length) console.log('CHYBY V KONZOLI', errors.slice(0, 6)); console.log(bad || errors.length ? `Neprošlo: ${bad}` : 'Vše prošlo.'); process.exit(bad || errors.length ? 1 : 0);
