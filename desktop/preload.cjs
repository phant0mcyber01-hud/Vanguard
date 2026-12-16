const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vanguardDesktop', {
  isDesktop: true,
  platform: process.platform,
  minimize: () => ipcRenderer.invoke('vanguard:window-minimize'),
  toggleMaximize: () => ipcRenderer.invoke('vanguard:window-maximize'),
  close: () => ipcRenderer.invoke('vanguard:window-close'),
  pickDirectory: () => ipcRenderer.invoke('vanguard:pick-directory'),
  saveReport: (defaultName, content) =>
    ipcRenderer.invoke('vanguard:save-report', { defaultName, content }),
});
