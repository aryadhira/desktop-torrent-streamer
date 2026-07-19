// Settings service with dialog for picking download directory.

import { dialog, app } from 'electron';
import { getSetting, setSetting, getAllSettings, ensureDefaults } from '../db/repositories/settings.repo.js';

export const settingsService = {
  ensureDefaults,
  getAll: getAllSettings,
  get<K extends keyof ReturnType<typeof getAllSettings>>(key: K): ReturnType<typeof getAllSettings>[K] {
    return getSetting(key);
  },
  set<K extends keyof ReturnType<typeof getAllSettings>>(key: K, value: ReturnType<typeof getAllSettings>[K]): void {
    setSetting(key, value);
  },
  async pickDownloadDir(): Promise<string | null> {
    const result = await dialog.showOpenDialog({
      title: 'Select Download Directory',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: getSetting('download_dir') || app.getPath('downloads'),
    });
    if (!result.canceled && result.filePaths[0]) {
      const path = result.filePaths[0];
      setSetting('download_dir', path);
      return path;
    }
    return null;
  },
};