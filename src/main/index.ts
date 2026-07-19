import { app, BrowserWindow, ipcMain } from 'electron';
import { createMainWindow } from './window.js';
import { createTray, setupHideToTray, setShouldQuit } from './tray.js';
import { registerIpcHandlers } from './ipc/handlers.js';
import { resumeAllDownloads } from './services/resume.js';
import { getEngine } from './torrent/engine.js';
import { settingsService } from './services/settings.js';
import { getDb } from './db/database.js';
import { getSourceManager, resetSourceManager } from './services/torrent-source-manager.js';

let mainWindow: BrowserWindow | null = null;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    mainWindow.show();
  }
});

app.whenReady().then(async () => {
  settingsService.ensureDefaults();
  getDb(); // init DB + WAL
  getSourceManager(); // Initialize source manager (loads all sources)

  mainWindow = createMainWindow();
  registerIpcHandlers();
  createTray(mainWindow);
  setupHideToTray(mainWindow);

  // Resume background downloads
  await resumeAllDownloads();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', async () => {
  setShouldQuit(true);
  // Persist any pending playback
  getEngine().listActive().forEach((h) => getEngine().pause(h));
  await getEngine().destroy();
  // Cleanup source manager
  resetSourceManager();
});

// IPC ping for renderer readiness
ipcMain.on('renderer-ready', () => {
  // no-op
});