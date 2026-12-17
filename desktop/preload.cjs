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
  getAppVersion: () => ipcRenderer.invoke('vanguard:get-app-version'),
  getUpdateState: () => ipcRenderer.invoke('vanguard:update-state'),
  checkForUpdates: () => ipcRenderer.invoke('vanguard:update-check'),
  installUpdate: () => ipcRenderer.invoke('vanguard:update-install'),
  onUpdateStatus: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('vanguard:update-status', handler);
    return () => ipcRenderer.removeListener('vanguard:update-status', handler);
  },
  onMenuCommand: (callback) => {
    const handler = (_event, command) => callback(command);
    ipcRenderer.on('vanguard:command', handler);
    return () => ipcRenderer.removeListener('vanguard:command', handler);
  },
});
