const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vanguardDesktop', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  minimize: () => ipcRenderer.invoke('vanguard:window-minimize'),
  toggleMaximize: () => ipcRenderer.invoke('vanguard:window-maximize'),
  close: () => ipcRenderer.invoke('vanguard:window-close'),
  pickDirectory: () => ipcRenderer.invoke('vanguard:pick-directory'),
  saveReport: (defaultName, content) =>
    ipcRenderer.invoke('vanguard:save-report', { defaultName, content }),
  revealInExplorer: (targetPath) =>
    ipcRenderer.invoke('vanguard:reveal-path', targetPath),
  onMenuCommand: (callback) => {
    const handler = (_event, command) => callback(command);
    ipcRenderer.on('vanguard:command', handler);
    return () => ipcRenderer.removeListener('vanguard:command', handler);
  },
});
