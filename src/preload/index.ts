import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '@shared/ipc';
import type { ReturnMap, EventMap } from '@shared/ipc';
import type { ListParams, AppSettings } from '@shared/types';

const api = {
  ytsList: (params: ListParams) =>
    ipcRenderer.invoke(IPC.ytsList, params) as Promise<ReturnMap[typeof IPC.ytsList]>,
  ytsDetail: (id: number) =>
    ipcRenderer.invoke(IPC.ytsDetail, id) as Promise<ReturnMap[typeof IPC.ytsDetail]>,

  torrentAdd: (magnet: string, title: string) =>
    ipcRenderer.invoke(IPC.torrentAdd, magnet, title) as Promise<ReturnMap[typeof IPC.torrentAdd]>,
  torrentRemove: (infoHash: string, deleteFiles?: boolean) =>
    ipcRenderer.invoke(IPC.torrentRemove, infoHash, deleteFiles) as Promise<ReturnMap[typeof IPC.torrentRemove]>,
  torrentPause: (infoHash: string) =>
    ipcRenderer.invoke(IPC.torrentPause, infoHash) as Promise<ReturnMap[typeof IPC.torrentPause]>,
  torrentResume: (infoHash: string) =>
    ipcRenderer.invoke(IPC.torrentResume, infoHash) as Promise<ReturnMap[typeof IPC.torrentResume]>,

  onTorrentProgress: (cb: (tick: EventMap[typeof IPC.torrentProgress]) => void) => {
    const listener = (_e: unknown, tick: EventMap[typeof IPC.torrentProgress]) => cb(tick);
    ipcRenderer.on(IPC.torrentProgress, listener);
    return () => ipcRenderer.removeListener(IPC.torrentProgress, listener);
  },

  reportPlayback: (infoHash: string, positionSec: number, totalSec: number) =>
    ipcRenderer.send(IPC.playbackReport, infoHash, positionSec, totalSec),

  downloadsList: () =>
    ipcRenderer.invoke(IPC.downloadsList) as Promise<ReturnMap[typeof IPC.downloadsList]>,

  settingsGet: (key: keyof AppSettings) =>
    ipcRenderer.invoke(IPC.settingsGet, key) as Promise<ReturnMap[typeof IPC.settingsGet]>,
  settingsSet: (key: keyof AppSettings, value: string) =>
    ipcRenderer.invoke(IPC.settingsSet, key, value) as Promise<ReturnMap[typeof IPC.settingsSet]>,
  pickDownloadDir: () =>
    ipcRenderer.invoke(IPC.pickDownloadDir) as Promise<ReturnMap[typeof IPC.pickDownloadDir]>,
};

contextBridge.exposeInMainWorld('api', api);

export type ExposedApi = typeof api;