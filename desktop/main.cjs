const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

let mainWindow = null;
let backendProcess = null;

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

async function ensureBackendDaemon() {
  const alive = await checkBackendAlive();
  if (alive) return;

  const repoRoot = path.resolve(__dirname, '..');
  const backendDir = path.join(repoRoot, 'backend');
  const winUvicorn = path.join(repoRoot, '.venv', 'Scripts', 'uvicorn.exe');
  const nixUvicorn = path.join(repoRoot, '.venv', 'bin', 'uvicorn');
  const binary = fs.existsSync(winUvicorn)
    ? winUvicorn
    : fs.existsSync(nixUvicorn)
      ? nixUvicorn
      : 'uvicorn';

  backendProcess = spawn(
    binary,
    ['app.main:app', '--host', '127.0.0.1', '--port', '8000'],
    {
      cwd: backendDir,
      shell: false,
      stdio: 'ignore',
      windowsHide: true,
    },
  );

  for (let i = 0; i < 25; i += 1) {
    await new Promise((r) => setTimeout(r, 250));
    if (await checkBackendAlive()) break;
  }
}

function createDesktopWindow() {
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1060,
    minHeight: 680,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#090A0D',
    title: 'Vanguard Studio — DevSecOps Workbench',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VANGUARD_DEV_URL;
  const builtIndex = path.resolve(__dirname, '..', 'frontend', 'dist', 'index.html');

  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else if (fs.existsSync(builtIndex)) {
    mainWindow.loadFile(builtIndex);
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
  if (mainWindow) mainWindow.close();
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

app.whenReady().then(async () => {
  await ensureBackendDaemon();
  createDesktopWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createDesktopWindow();
  });
});

app.on('window-all-closed', () => {
  if (backendProcess) {
    try {
      backendProcess.kill();
    } catch (_) {}
  }
  if (process.platform !== 'darwin') app.quit();
});
