import { create } from 'zustand';
import type { ProgressTick } from '@shared/types';

interface DownloadsState {
  progress: Record<string, ProgressTick>;
  setProgress: (tick: ProgressTick) => void;
  clear: (infoHash: string) => void;
}

export const useDownloadsStore = create<DownloadsState>((set) => ({
  progress: {},
  setProgress: (tick) =>
    set((state) => ({ progress: { ...state.progress, [tick.info_hash]: tick } })),
  clear: (infoHash) =>
    set((state) => {
      const { [infoHash]: _omit, ...rest } = state.progress;
      return { progress: rest };
    }),
}));

interface UIState {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarOpen: true,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));