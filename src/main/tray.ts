import { Tray, Menu, app, BrowserWindow, nativeImage } from 'electron';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { getEngine } from './torrent/engine.js';

let tray: Tray | null = null;

export function createTray(mainWindow: BrowserWindow): Tray {
  const iconPath = join(__dirname, '../../resources/tray-icon.png');

  const trayImage = existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();

  tray = new Tray(trayImage);

  tray.setToolTip('TorrentStream');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show', click: () => { mainWindow.show(); mainWindow.focus(); } },
    { type: 'separator' },
    { label: 'Pause All', click: () => getEngine().listActive().forEach((h) => getEngine().pause(h)) },
    { label: 'Resume All', click: () => getEngine().listActive().forEach((h) => getEngine().resume(h)) },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.quit(); } },
  ]));

  tray.on('click', () => { mainWindow.show(); mainWindow.focus(); });

  Menu.setApplicationMenu(null);
  return tray;
}

export function destroyTray(): void {
  if (tray && !tray.isDestroyed()) tray.destroy();
  tray = null;
}

// Handle hide-to-tray on close
let shouldQuit = false;
export function setShouldQuit(v: boolean) { shouldQuit = v; }

export function setupHideToTray(mainWindow: BrowserWindow): void {
  mainWindow.on('close', (e) => {
    if (!shouldQuit) {
      e.preventDefault();
      mainWindow.hide();
      return;
    }
    // Ensure downloads are paused before quit
    getEngine().listActive().forEach((h) => getEngine().pause(h));
  });
}