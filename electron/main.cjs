const { app, BrowserWindow, Tray, Menu, Notification, globalShortcut, ipcMain, nativeImage, protocol, net, session, screen, shell } = require('electron');
const path = require('node:path'), { pathToFileURL } = require('node:url');
const DIST = path.join(__dirname, '..', 'dist'), ICON = path.join(__dirname, 'icon.png'), KEYS = [['Control+Space', 'Ctrl + mezerník'], ['Control+Shift+Space', 'Ctrl + Shift + mezerník'], ['Control+Alt+U', 'Ctrl + Alt + U']];
let win, quick, tray, quitting = false, shortcut = KEYS[0][1];

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('cz.ukolix.app');
app.on('second-instance', () => show());

const options = (extra) => ({ icon: ICON, backgroundColor: '#F3F6F7', autoHideMenuBar: true, show: false, ...extra, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false, additionalArguments: ['--zkratka=' + shortcut] } });
function guard(w) { w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; }); w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://ukolix/')) e.preventDefault(); }); }
function main(hidden) {
  win = new BrowserWindow(options({ width: 1280, height: 860, minWidth: 380, minHeight: 560, title: 'Úkolix' })); guard(win);
  win.loadURL('app://ukolix/index.html'); if (!hidden) win.once('ready-to-show', () => win.show());
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
}
function quickWindow() {
  quick = new BrowserWindow(options({ width: 640, height: 600, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, title: 'Úkolix, diktování' })); guard(quick);
  quick.loadURL('app://ukolix/index.html#rychle'); quick.on('close', (e) => { if (!quitting) { e.preventDefault(); quick.hide(); } });
}
function show(go) { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (go) win.webContents.send('go', go); }
function dictate() {
  if (quick.isVisible()) return quick.hide();
  const { workArea: a } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); quick.setPosition(Math.round(a.x + (a.width - 640) / 2), Math.round(a.y + a.height * 0.12)); quick.show(); quick.focus(); quick.webContents.send('quick');
}
app.whenReady().then(() => {
  protocol.handle('app', (req) => { const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname))); return file.startsWith(DIST + path.sep) ? net.fetch(pathToFileURL(file).toString()) : new Response('', { status: 404 }); });
  session.defaultSession.setPermissionRequestHandler((wc, what, done) => done(['media', 'clipboard-sanitized-write'].includes(what) && wc.getURL().startsWith('app://ukolix/')));
  for (const [key, name] of KEYS) if (globalShortcut.register(key, dictate)) { shortcut = name; break; }
  const login = process.argv.includes('--u-hodin'); main(login); quickWindow();
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, args: ['--u-hodin'] });
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 })); tray.setToolTip('Úkolix'); tray.on('click', () => show());
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Otevřít Úkolix', click: () => show() }, { label: `Diktovat (${shortcut})`, click: dictate }, { label: 'Co mám dnes?', click: () => show('rano-cti') }, { type: 'separator' }, { label: 'Ukončit', click: () => { quitting = true; app.quit(); } }]));
});
app.on('before-quit', () => { quitting = true; }); app.on('will-quit', () => globalShortcut.unregisterAll()); app.on('window-all-closed', () => {});
const live = new Set();
ipcMain.on('notify', (_e, n) => { const x = new Notification({ title: String(n.title), body: String(n.body), icon: ICON }); live.add(x); x.on('click', () => { show(n.go); live.delete(x); }); x.on('close', () => live.delete(x)); x.show(); });
ipcMain.on('hide-quick', () => quick.hide()); ipcMain.on('open-main', (_e, go) => show(go)); ipcMain.on('badge', (_e, n) => tray?.setToolTip(n ? `Úkolix, dnes zbývá ${n}` : 'Úkolix, dnes hotovo'));
