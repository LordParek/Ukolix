const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ukolix', {
  shortcut: (process.argv.find((a) => a.startsWith('--zkratka=')) ?? '=Ctrl + mezerník').split('=')[1],
  notify: (n) => ipcRenderer.send('notify', n), hideQuick: () => ipcRenderer.send('hide-quick'), openMain: (go) => ipcRenderer.send('open-main', go), badge: (n) => ipcRenderer.send('badge', n),
  speechReady: () => ipcRenderer.invoke('rec-ready'), transcribe: (pcm) => ipcRenderer.invoke('transcribe', pcm), onProgress: (f) => { const g = (_e, n) => f(n); ipcRenderer.on('rec-progress', g); return () => ipcRenderer.removeListener('rec-progress', g); },
  onGo: (f) => { ipcRenderer.removeAllListeners('go'); ipcRenderer.on('go', (_e, go) => f(go)); }, onQuick: (f) => { ipcRenderer.removeAllListeners('quick'); ipcRenderer.on('quick', () => f()); },
});
