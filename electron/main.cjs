const { nativeTheme, app, BrowserWindow, Tray, Menu, Notification, globalShortcut, ipcMain, nativeImage, protocol, net, session, screen, shell, utilityProcess } = require('electron');
const path = require('node:path'), { pathToFileURL } = require('node:url');
const DIST = path.join(__dirname, '..', 'dist'), ICON = path.join(__dirname, 'icon.png'), KEYS = [['Control+Space', 'Ctrl + mezerník'], ['Control+Shift+Space', 'Ctrl + Shift + mezerník'], ['Control+Alt+U', 'Ctrl + Alt + U']], OPEN = ['Control+Shift+Space', 'Control+Alt+U']; // Ctrl + Alt + mezerník má Claude
const GOOD = /^(?=(Control|Alt|F\d))((Control|Alt|Shift)\+)*([A-Z0-9]|Space|F([1-9]|1[0-2]))$/, COMMON = /^(Control|Alt)\+[A-Z0-9]$/, nice = (k) => k.replace('Control', 'Ctrl').replace('Space', 'mezerník').replaceAll('+', ' + ');
const check = process.argv.find((a) => a.startsWith('--overit='));
let win, quick, tray, quitting = false, shortcut = KEYS[0][1], openKey = '';

// Hlavička User-Agent musí být bez diakritiky, jinak Supabase neuloží přihlášení (invalid byte sequence for UTF8).
app.userAgentFallback = app.userAgentFallback.replace(/\S*[^\x20-\x7e]\S*/g, `Ukolix/${app.getVersion()}`);
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('cz.ukolix.app');
app.on('second-instance', () => show());

const options = (extra) => ({ icon: ICON, backgroundColor: nativeTheme.shouldUseDarkColors ? '#151619' : '#FFFFFF', autoHideMenuBar: true, show: false, ...extra, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false, additionalArguments: ['--zkratka=' + shortcut, '--verze=' + app.getVersion()] } });
function guard(w) { w.webContents.setWindowOpenHandler(({ url }) => { if (/^(https|webcal):\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; }); w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://ukolix/')) { e.preventDefault(); if (/^webcal:\/\//.test(url)) shell.openExternal(url); } }); }
function main(hidden) {
  win = new BrowserWindow(options({ width: 1280, height: 860, minWidth: 380, minHeight: 560, title: 'Úkolix' })); guard(win);
  win.loadURL('app://ukolix/index.html'); if (!hidden) win.once('ready-to-show', () => win.show());
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
}
function quickWindow() {
  quick = new BrowserWindow(options({ width: 640, height: 680, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, title: 'Úkolix, diktování' })); guard(quick);
  quick.loadURL('app://ukolix/index.html#rychle'); quick.on('close', (e) => { if (!quitting) { e.preventDefault(); quick.hide(); } });
}
function show(go) { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (go) win.webContents.send('go', go); }
// Zkratka na otevření, jde změnit v Nastavení a pamatuje se v tomhle počítači.
const keyFile = () => path.join(app.getPath('userData'), 'zkratka.txt');
function savedKey() { try { const k = require('node:fs').readFileSync(keyFile(), 'utf8').trim(); return GOOD.test(k) ? k : ''; } catch { return ''; } }
function useKey(key) { if (globalShortcut.isRegistered(key)) return false; try { if (!globalShortcut.register(key, toggle)) return false; } catch { return false; } openKey = key; trayMenu(); return true; }
ipcMain.handle('open-key', (e, key) => {
  if (!ours(e) || key === undefined) return { name: openKey && nice(openKey) };
  const old = openKey; if (old) globalShortcut.unregister(old);
  if (key === '') return { name: nice(old) }; // člověk právě mačká novou, stará zatím nereaguje
  if (key === 'zpet') { if (old) useKey(old); return { name: nice(openKey) }; }
  if (GOOD.test(key) && COMMON.test(key)) { if (old) useKey(old); return { name: nice(openKey), error: 'Tuhle zkratku používají jiné programy, třeba Ctrl + Z je Zpět. Přidejte k ní Alt nebo Shift.' }; }
  if (GOOD.test(key) && useKey(key)) { try { require('node:fs').writeFileSync(keyFile(), key); } catch { /* platí aspoň do vypnutí */ } return { name: nice(key) }; }
  if (old) useKey(old); return { name: nice(openKey), error: GOOD.test(String(key)) ? 'Tuhle zkratku už používá jiný program. Zkuste jinou.' : 'Použijte Ctrl nebo Alt a k tomu písmeno, číslo nebo mezerník.' };
});
/** Zkratka na otevření: ukáže okno, a když už je vpředu, zase ho schová. */
function toggle() { quick.hide(); if (win.isVisible() && !win.isMinimized() && win.isFocused()) win.hide(); else show(); }
function dictate() {
  if (quick.isVisible()) return quick.hide();
  const { workArea: a } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); quick.setPosition(Math.round(a.x + (a.width - 640) / 2), Math.round(a.y + a.height * 0.12)); quick.show(); quick.focus(); quick.webContents.send('quick');
}
app.whenReady().then(() => {
  protocol.handle('app', (req) => { const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname))); return file.startsWith(DIST + path.sep) ? net.fetch(pathToFileURL(file).toString()) : new Response('', { status: 404 }); });
  session.defaultSession.setPermissionRequestHandler((wc, what, done) => done(['media', 'clipboard-sanitized-write'].includes(what) && wc.getURL().startsWith('app://ukolix/')));
  for (const [key, name] of KEYS) if (globalShortcut.register(key, dictate)) { shortcut = name; break; }
  for (const key of [savedKey(), ...OPEN]) if (key && useKey(key)) break; // vlastní, jinak první volná
  const login = process.argv.includes('--u-hodin'); main(login); quickWindow();
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, args: ['--u-hodin'] });
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 })); tray.setToolTip('Úkolix'); tray.on('click', () => show());
  trayMenu();
});
function trayMenu() {
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: openKey ? `Otevřít Úkolix (${nice(openKey)})` : 'Otevřít Úkolix', click: () => show() }, { label: `Diktovat (${shortcut})`, click: dictate }, { label: 'Co mám dnes?', click: () => show('rano-cti') }, { type: 'separator' }, { label: 'Ukončit', click: () => { quitting = true; app.quit(); } }]));
}
// ---- aktualizace: stáhne se na pozadí, nainstaluje se tlačítkem nebo při ukončení
let update = { state: 'none' }, updater, asked = false;
const tellUpdate = (u) => { update = u; win?.webContents.send('update', u); };
function startUpdater() {
  // Zkouška aktualizace při sestavení: jen z tohoto počítače.
  const feed = process.argv.find((a) => /^--zkouska-aktualizace=http:\/\/127\.0\.0\.1:\d+$/.test(a))?.split('=')[1];
  if (!app.isPackaged || (check && !feed)) return; updater = require('electron-updater').autoUpdater; updater.logger = null; updater.autoDownload = true; updater.autoInstallOnAppQuit = true;
  if (feed) updater.setFeedURL({ provider: 'generic', url: feed });
  updater.on('update-available', (i) => tellUpdate({ state: 'loading', version: i.version, percent: 0 })); updater.on('download-progress', (p) => tellUpdate({ ...update, state: 'loading', percent: Math.round(p.percent) }));
  updater.on('update-not-available', () => tellUpdate({ state: 'none' })); updater.on('error', (e) => { if (feed) console.error(e); tellUpdate(asked ? { state: 'error', error: 'Nejde zjistit nebo stáhnout novou verzi. Zkontrolujte internet.' } : { state: 'none' }); asked = false; });
  updater.on('update-downloaded', (i) => { tellUpdate({ state: 'ready', version: i.version }); if (feed) installUpdate(); });
  const look = () => { if (update.state === 'none' || update.state === 'error') updater.checkForUpdates().catch(() => {}); }; setTimeout(look, feed ? 1000 : 15_000); setInterval(look, 30 * 60_000);
}
function installUpdate() { if (!updater || update.state !== 'ready') return; quitting = true; rec?.kill(); setTimeout(() => updater.quitAndInstall(true, true), 500); }
const ours = (e) => e.senderFrame?.url.startsWith('app://ukolix/');
ipcMain.handle('update-state', () => update); ipcMain.handle('update-install', (e) => { if (ours(e)) installUpdate(); });
ipcMain.handle('update-check', async (e) => { if (!ours(e) || !updater || update.state === 'loading' || update.state === 'ready') return; asked = true; await updater.checkForUpdates().catch(() => {}); asked = false; });
app.whenReady().then(startUpdater);
// ---- řeč na text
let rec, recId = 0, recIdle; const recWait = new Map();
function transcribe(pcm) {
  if (!rec) {
    rec = utilityProcess.fork(path.join(__dirname, 'rec.cjs'), [path.join(app.getPath('userData'), 'cestina')], { serviceName: 'Úkolix, řeč' }); const mine = rec;
    rec.on('message', (m) => { if (m.progress !== undefined) { for (const w of [win, quick]) w?.webContents.send('rec-progress', m.progress); return; } recWait.get(m.id)?.(m); recWait.delete(m.id); });
    rec.on('exit', () => { if (rec === mine) rec = undefined; for (const f of recWait.values()) f({ error: 'Přepis řeči se zastavil. Zkuste to znovu.' }); recWait.clear(); });
  }
  clearTimeout(recIdle); const id = ++recId;
  return new Promise((ok) => { recWait.set(id, (m) => { clearTimeout(recIdle); recIdle = setTimeout(() => rec?.kill(), 10 * 60_000); ok({ text: m.text ?? '', error: m.error }); }); rec.postMessage({ id, pcm }); }); // po deseti minutách uvolní paměť
}
ipcMain.handle('rec-ready', () => require('node:fs').existsSync(path.join(app.getPath('userData'), 'cestina', 'encoder.int8.onnx'))); // stahuje se jako poslední
ipcMain.handle('transcribe', (e, pcm) => (e.senderFrame?.url.startsWith('app://ukolix/') && (pcm === null || (pcm instanceof ArrayBuffer && pcm.byteLength < 16000 * 4 * 60)) ? transcribe(pcm) : { text: '', error: 'Neplatná nahrávka.' }));
// Kontrola hotového instalátoru na GitHubu: Úkolix.exe --overit=nahravka.pcm

if (check) app.whenReady().then(async () => {
  const fs = require('node:fs'), file = check.slice(9), raw = fs.readFileSync(file), out = {};
  try { await new Promise((r) => (win.webContents.isLoading() ? win.webContents.once('did-finish-load', r) : r())); await new Promise((r) => setTimeout(r, 3000));
    out.okno = await win.webContents.executeJavaScript('document.body.innerText.slice(0, 120)'); out.mikrofon = await win.webContents.executeJavaScript('isSecureContext && !!navigator.mediaDevices && !!window.ukolix'); out.zkratka = shortcut; out.otevreni = openKey; out.zmena = await win.webContents.executeJavaScript("(async () => { const o = window.ukolix.openKey; return [(await o('Control+Alt+K')).name, !!(await o('Control+Space')).error, !!(await o('Shift+A')).error, !!(await o('Control+Z')).error, (await o('Control+Shift+Space')).name].join('|'); })()"); const nap = () => new Promise((r) => setTimeout(r, 700)); show(); await nap(); const a = win.isVisible() && win.isFocused(); toggle(); await nap(); const b = win.isVisible(); toggle(); await nap(); out.prepnuti = [a, b, win.isVisible()].join();
    out.slozka = app.getPath('userData'); session.defaultSession.webRequest.onSendHeaders({ urls: ['https://*.supabase.co/*'] }, (d) => { out.hlavicky = Object.values(d.requestHeaders).join(' | '); out.ua = d.requestHeaders['User-Agent']; });
    out.server = await win.webContents.executeJavaScript(`fetch('${process.env.OVERIT_URL}/auth/v1/health').then((r) => r.status, String)`);
    const pcm = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength); out.prvni = await transcribe(pcm); const t = Date.now(); out.druha = await transcribe(pcm); out.ms = Date.now() - t; out.pripraveno = await win.webContents.executeJavaScript('window.ukolix.speechReady()');
  } catch (e) { out.chyba = String(e); } fs.writeFileSync(file + '.json', JSON.stringify(out)); quitting = true; app.quit();
});
app.on('before-quit', () => { quitting = true; }); app.on('will-quit', () => globalShortcut.unregisterAll()); app.on('window-all-closed', () => {});
// ---- týdenní záloha do Dokumentů
ipcMain.handle('backup', (e, name, json, keep) => {
  if (!ours(e) || !/^Ukolix-zaloha-\d{4}-\d\d-\d\d\.json$/.test(name) || typeof json !== 'string' || json.length > 50e6) return { where: '' };
  const fs = require('node:fs'), dir = path.join(app.getPath('documents'), 'Úkolix zálohy');
  try { fs.mkdirSync(dir, { recursive: true }); const tmp = path.join(dir, name + '.tmp'); fs.writeFileSync(tmp, json); fs.renameSync(tmp, path.join(dir, name)); // půlka souboru nikdy nepřepíše starou zálohu
    fs.readdirSync(dir).filter((f) => /^Ukolix-zaloha-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().slice(0, -Math.max(2, Number(keep) || 8)).forEach((f) => fs.unlinkSync(path.join(dir, f))); return { where: 'Dokumenty, složka Úkolix zálohy' }; } catch { return { where: '' }; }
});
const live = new Set();
ipcMain.on('notify', (_e, n) => { const x = new Notification({ title: String(n.title), body: String(n.body), icon: ICON, ...(n.task ? { actions: ['Dokončeno', 'Posunout', 'Nechat být'].map((text) => ({ type: 'button', text })) } : {}) }); live.add(x);
  x.on('action', (e, old) => { const i = e?.actionIndex ?? old; live.delete(x); if (i === 0 || i === 2) win?.webContents.send('go', `akce-${i ? 'nechat' : 'hotovo'}/${n.task}`); else show(n.go); });
  x.on('click', () => { show(n.go); live.delete(x); }); x.on('close', () => live.delete(x)); x.show(); });
ipcMain.on('hide-quick', () => quick.hide()); ipcMain.on('open-main', (_e, go) => { quick.hide(); show(go); }); ipcMain.on('badge', (_e, n) => tray?.setToolTip(n ? `Úkolix, dnes zbývá ${n}` : 'Úkolix, dnes hotovo'));
