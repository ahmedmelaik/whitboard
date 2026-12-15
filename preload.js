const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('native', {
  saveFile: (defaultName, filters, data) => ipcRenderer.invoke('save-file', { defaultName, filters, data }),
  saveFiles: (files) => ipcRenderer.invoke('save-files', { files }),
  openFile: () => ipcRenderer.invoke('open-file'),
  setTitle: (t) => ipcRenderer.send('set-title', t),
});
