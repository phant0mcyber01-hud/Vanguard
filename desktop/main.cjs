const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { createUpdater } = require('./updater.cjs');

let mainWindow = null;
let tray = null;
let backendProcess = null;
let isQuitting = false;
let updater = null;
let updateInterval = null;

const ICON_PNG = path.join(__dirname, 'assets', 'icon.png');
const ICON_ICO = path.join(__dirname, 'assets', 'icon.ico');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function checkBackendAlive() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:8000/api/v1/health', (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(900, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function stopBackendProcess() {
  if (!backendProcess) return;
  const proc = backendProcess;
  backendProcess = null;
  try {
    proc.kill();
  } catch (_) {}
}

async function ensureBackendDaemon() {
  const alive = await checkBackendAlive();
  if (alive) return;

  const repoRoot = path.resolve(__dirname, '..');
  const binName = process.platform === 'win32' ? 'vanguard-backend.exe' : 'vanguard-backend';
  const packagedBin = process.resourcesPath
    ? path.join(process.resourcesPath, 'backend-bin', binName)
    : '';
  const localDevBin = path.join(__dirname, 'backend-bin', binName);

  const env = {
    ...process.env,
    VANGUARD_HOST: '127.0.0.1',
    VANGUARD_PORT: '8000',
  };

  let binary = null;
  let args = [];
  let cwd = repoRoot;

  if (packagedBin && fs.existsSync(packagedBin)) {
    binary = packagedBin;
    cwd = path.dirname(packagedBin);
    const dbPath = path.join(app.getPath('userData'), 'vanguard_desktop.db').replace(/\\/g, '/');
    env.DATABASE_URL = `sqlite:///${dbPath}`;
  } else if (fs.existsSync(localDevBin) && !fs.existsSync(path.join(repoRoot, '.venv'))) {
    binary = localDevBin;
    cwd = path.dirname(localDevBin);
    const dbPath = path.join(app.getPath('userData'), 'vanguard_desktop.db').replace(/\\/g, '/');
    env.DATABASE_URL = `sqlite:///${dbPath}`;
  } else {
    const repoBackend = path.join(repoRoot, 'backend');
    const resBackend = process.resourcesPath ? path.join(process.resourcesPath, 'backend') : '';
    const backendDir = fs.existsSync(repoBackend) ? repoBackend : resBackend;
    if (!backendDir || !fs.existsSync(backendDir)) return;

    const winUvicorn = path.join(repoRoot, '.venv', 'Scripts', 'uvicorn.exe');
    const nixUvicorn = path.join(repoRoot, '.venv', 'bin', 'uvicorn');

    binary = process.platform === 'win32' ? 'python' : 'python3';
    args = ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'];

    if (fs.existsSync(winUvicorn)) {
      binary = winUvicorn;
      args = ['app.main:app', '--host', '127.0.0.1', '--port', '8000'];
    } else if (fs.existsSync(nixUvicorn)) {
      binary = nixUvicorn;
      args = ['app.main:app', '--host', '127.0.0.1', '--port', '8000'];
    }

    cwd = backendDir;
    if (backendDir === resBackend) {
      const dbPath = path.join(app.getPath('userData'), 'vanguard_desktop.db').replace(/\\/g, '/');
      env.DATABASE_URL = `sqlite:///${dbPath}`;
    }
  }

  backendProcess = spawn(binary, args, {
    cwd,
    env,
    shell: false,
    stdio: 'ignore',
    windowsHide: true,
  });

  backendProcess.on('exit', () => {
    backendProcess = null;
  });

  for (let i = 0; i < 48; i += 1) {
    await new Promise((r) => setTimeout(r, 250));
    if (await checkBackendAlive()) break;
  }
}

function sendCommand(cmd) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.webContents.send('vanguard:command', cmd);
  }
}

function createTray() {
  if (tray) return;
  const imgPath = fs.existsSync(ICON_PNG) ? ICON_PNG : ICON_ICO;
  if (!fs.existsSync(imgPath)) return;
  const icon = nativeImage.createFromPath(imgPath).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('Vanguard Studio — DevSecOps Desktop Workbench');
  const menu = Menu.buildFromTemplate([
    { label: 'Show Vanguard Studio', click: () => mainWindow && mainWindow.show() },
    { label: 'Open Workspace Folder…', click: () => sendCommand('open-folder') },
    { label: 'Open Live AST Sandbox', click: () => sendCommand('open-sandbox') },
    {
      label: 'Check for Updates…',
      click: () => {
        if (mainWindow) mainWindow.show();
        if (updater) updater.checkForUpdates();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit Vanguard Studio',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createDesktopWindow() {
  const isMac = process.platform === 'darwin';
  const windowIcon =
    process.platform === 'win32' && fs.existsSync(ICON_ICO)
      ? ICON_ICO
      : fs.existsSync(ICON_PNG)
        ? ICON_PNG
        : undefined;

  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1060,
    minHeight: 680,
    show: false,
    frame: isMac,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 14, y: 12 } } : {}),
    backgroundColor: '#090A0E',
    icon: windowIcon,
    title: 'Vanguard Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VANGUARD_DEV_URL;
  const packagedIndex = path.join(__dirname, 'renderer', 'index.html');
  const repoBuiltIndex = path.resolve(__dirname, '..', 'frontend', 'dist', 'index.html');

  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else if (fs.existsSync(packagedIndex)) {
    mainWindow.loadFile(packagedIndex);
  } else if (fs.existsSync(repoBuiltIndex)) {
    mainWindow.loadFile(repoBuiltIndex);
  } else {
    mainWindow.loadURL('http://127.0.0.1:5173');
  }
}

ipcMain.handle('vanguard:window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle('vanguard:window-maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});

ipcMain.handle('vanguard:window-close', () => {
  if (mainWindow) {
    isQuitting = true;
    mainWindow.close();
  }
});

ipcMain.handle('vanguard:pick-directory', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Repository or Folder to Audit with Vanguard',
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('vanguard:save-report', async (_event, { defaultName, content }) => {
  if (!mainWindow) return false;
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Vanguard Security Report',
    defaultPath: defaultName || 'vanguard-report.sarif.json',
  });
  if (result.canceled || !result.filePath) return false;
  fs.writeFileSync(result.filePath, content, 'utf-8');
  return result.filePath;
});

ipcMain.handle('vanguard:reveal-path', (_event, targetPath) => {
  if (targetPath && typeof targetPath === 'string' && fs.existsSync(targetPath)) {
    shell.showItemInFolder(targetPath);
    return true;
  }
  return false;
});

ipcMain.handle('vanguard:get-app-version', () => app.getVersion());

ipcMain.handle('vanguard:update-state', () => (updater ? updater.getState() : null));

ipcMain.handle('vanguard:update-check', async () => {
  if (!updater) return null;
  return updater.checkForUpdates();
});

ipcMain.handle('vanguard:update-install', async () => {
  if (!updater) return null;
  return updater.downloadAndInstallUpdate();
});

app.whenReady().then(async () => {
  app.setAppUserModelId('security.vanguard.studio');
  updater = createUpdater(
    (statusPayload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('vanguard:update-status', statusPayload);
      }
    },
    () => {
      isQuitting = true;
      stopBackendProcess();
    },
  );

  await ensureBackendDaemon();
  createDesktopWindow();
  createTray();

  // Check for updates silently 5s after launch and every 4 hours (never installs without user click)
  setTimeout(() => {
    if (updater) updater.checkForUpdates().catch(() => {});
  }, 5000);
  updateInterval = setInterval(() => {
    if (updater) updater.checkForUpdates().catch(() => {});
  }, 4 * 60 * 60 * 1000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createDesktopWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  if (updateInterval) clearInterval(updateInterval);
  stopBackendProcess();
});

app.on('window-all-closed', () => {
  stopBackendProcess();
  if (process.platform !== 'darwin' || isQuitting) {
    app.quit();
  }
});
