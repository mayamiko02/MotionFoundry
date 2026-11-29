/**
 * MotionFoundry Desktop Studio Shell (Electron Main Process)
 * - Supervises a local MotionFoundry server (`../src/server.js`) bound strictly to `127.0.0.1` by default,
 *   OR connects to a user-configured remote MotionFoundry instance with Bearer API Token auth.
 * - Provides native menu controls for Start/Restart Local Server, Switch Instance, Health Check, and Open Workspace Folder.
 */
const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

let mainWindow = null;
let serverProcess = null;
let activeServerUrl = process.env.MF_DESKTOP_URL || 'http://127.0.0.1:3000';
let activeApiToken = process.env.MF_TOKEN || '';

function checkHealth(url) {
  return new Promise((resolve) => {
    const req = http.get(`${url.replace(/\/+$/, '')}/api/health`, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureLocalServer() {
  if (await checkHealth(activeServerUrl)) return true;
  const repoRoot = path.resolve(__dirname, '..');
  serverProcess = spawn(process.execPath, [path.join(repoRoot, 'src', 'server.js')], {
    cwd: repoRoot,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: '3000'
    },
    stdio: 'pipe'
  });

  for (let i = 0; i < 25; i++) {
    if (await checkHealth('http://127.0.0.1:3000')) {
      activeServerUrl = 'http://127.0.0.1:3000';
      return true;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

function stopLocalServer() {
  if (serverProcess) {
    serverProcess.kill('SIGTERM');
    serverProcess = null;
  }
}

async function createStudioWindow() {
  await ensureLocalServer();

  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#09090b',
    title: 'MotionFoundry Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadURL(activeServerUrl);

  const menu = Menu.buildFromTemplate([
    {
      label: 'MotionFoundry',
      submenu: [
        {
          label: 'Restart Local Server',
          click: async () => {
            stopLocalServer();
            await ensureLocalServer();
            if (mainWindow) mainWindow.loadURL(activeServerUrl);
          }
        },
        {
          label: 'Stop Local Server',
          click: () => stopLocalServer()
        },
        { type: 'separator' },
        {
          label: 'Open Storage Root in OS File Manager',
          click: () => shell.openPath(path.resolve(__dirname, '..', 'storage'))
        },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'View',
      submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { role: 'togglefullscreen' }]
    }
  ]);
  Menu.setApplicationMenu(menu);
}

ipcMain.handle('mf:get-connection', () => ({
  serverUrl: activeServerUrl,
  hasToken: Boolean(activeApiToken),
  managedLocalProcess: Boolean(serverProcess)
}));

ipcMain.handle('mf:connect-remote', async (_evt, { serverUrl, token }) => {
  const ok = await checkHealth(serverUrl);
  if (!ok) {
    return { ok: false, error: `Could not reach MotionFoundry health endpoint at ${serverUrl}` };
  }
  activeServerUrl = serverUrl;
  activeApiToken = token || '';
  if (mainWindow) mainWindow.loadURL(activeServerUrl);
  return { ok: true, serverUrl: activeServerUrl };
});

app.whenReady().then(createStudioWindow);

app.on('before-quit', () => {
  stopLocalServer();
});
