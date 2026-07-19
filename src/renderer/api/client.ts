import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { ListParams, AddTorrentResult } from '@shared/types';

export function useYtsList(params: ListParams) {
  return useQuery({
    queryKey: ['yts', params],
    queryFn: () => window.api.ytsList(params),
  });
}

export function useYtsDetail(id: number | null) {
  return useQuery({
    queryKey: ['yts-detail', id],
    queryFn: () => (id ? window.api.ytsDetail(id) : Promise.resolve(null)),
    enabled: !!id,
  });
}

export function useDownloads() {
  return useQuery({
    queryKey: ['downloads'],
    queryFn: () => window.api.downloadsList(),
    refetchInterval: 5000,
  });
}

export function useTorrentAdd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ magnet, title }: { magnet: string; title: string }) =>
      window.api.torrentAdd(magnet, title),
    onSuccess: (_data: AddTorrentResult) => {
      qc.invalidateQueries({ queryKey: ['downloads'] });
    },
  });
}

export function useTorrentRemove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ infoHash, deleteFiles }: { infoHash: string; deleteFiles?: boolean }) =>
      window.api.torrentRemove(infoHash, deleteFiles),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['downloads'] }),
  });
}

export function useTorrentPause() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (infoHash: string) => window.api.torrentPause(infoHash),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['downloads'] }),
  });
}

export function useTorrentResume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (infoHash: string) => window.api.torrentResume(infoHash),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['downloads'] }),
  });
}