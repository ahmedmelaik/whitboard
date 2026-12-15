const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('native', {
  saveFile: (defaultName, filters, data) => ipcRenderer.invoke('save-file', { defaultName, filters, data }),
  saveFiles: (files) => ipcRenderer.invoke('save-files', { files }),
  openFile: (opts) => ipcRenderer.invoke('open-file', opts),
  setTitle: (t) => ipcRenderer.send('set-title', t),
  pendingOpen: () => ipcRenderer.invoke('pending-open'),
  onOpenRequest: (fn) => ipcRenderer.on('open-request', fn),
  onFlushClose: (fn) => ipcRenderer.on('flush-and-close', fn),
  closeNow: () => ipcRenderer.send('close-now'),
  displays: () => ipcRenderer.invoke('displays'),
  openUrl: (url) => ipcRenderer.send('open-url', url),
  hwr: (req) => ipcRenderer.invoke('hwr', req),
  shareStart: (name, bytes) => ipcRenderer.invoke('share-start', { name, bytes }),
  shareStop: () => ipcRenderer.invoke('share-stop'),
  sync: {
    get: () => ipcRenderer.invoke('sync-get'),
    set: (dir) => ipcRenderer.invoke('sync-set', dir),
    now: () => ipcRenderer.invoke('sync-now'),
  },
  onUpdateReady: (fn) => ipcRenderer.on('update-ready', (_e, info) => fn(info)),
  installUpdate: () => ipcRenderer.send('update-install'),
  version: () => ipcRenderer.invoke('app-version'),
  store: {
    list: () => ipcRenderer.invoke('store-list'),
    load: (id) => ipcRenderer.invoke('store-load', id),
    save: (meta, text) => ipcRenderer.invoke('store-save', { meta, text }),
    meta: (meta) => ipcRenderer.invoke('store-meta', meta),
    remove: (id) => ipcRenderer.invoke('store-delete', id),
  },
});
