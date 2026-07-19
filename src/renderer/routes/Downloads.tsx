import React from 'react';
import { useDownloads, useTorrentPause, useTorrentResume, useTorrentRemove } from '../api/client.js';
import { useDownloadsStore } from '../store/index.js';

export default function Downloads() {
  const { data: list = [], isLoading } = useDownloads();
  const pauseMut = useTorrentPause();
  const resumeMut = useTorrentResume();
  const removeMut = useTorrentRemove();
  const liveProgress = useDownloadsStore((s) => s.progress);

  // Subscribe to progress events
  React.useEffect(() => {
    if (!window.api) return;
    const unsubscribe = window.api.onTorrentProgress((tick) => {
      useDownloadsStore.getState().setProgress(tick);
    });
    return unsubscribe;
  }, []);

  if (isLoading) return <div className="spinner" />;

  return (
    <div>
      <h1>Downloads</h1>
      {list.length === 0 ? (
        <p>No active downloads. Browse movies to start streaming.</p>
      ) : (
        <div className="table-scroll">
        <table className="downloads-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Status</th>
              <th>Progress</th>
              <th>Speed</th>
              <th>Peers</th>
              <th>ETA</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((row) => {
              const live = liveProgress[row.info_hash];
              const progress = live ? live.progress : (row.total_bytes ? row.downloaded_bytes / row.total_bytes : 0);
              return (
                <tr key={row.info_hash}>
                  <td>{row.title}</td>
                  <td>
                    <span className="badge">{live?.status ?? row.status}</span>
                  </td>
                  <td>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{Math.round(progress * 100)}%</span>
                  </td>
                  <td>{live ? `${formatBytes(live.download_speed)}/s` : '—'}</td>
                  <td>{live ? live.num_peers : 0}</td>
                  <td>{live && live.time_remaining > 0 ? formatEta(live.time_remaining) : '∞'}</td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    {(row.status === 'paused' || live?.status === 'paused') ? (
                      <button className="btn btn-secondary" onClick={() => resumeMut.mutate(row.info_hash)}>Resume</button>
                    ) : (
                      <button className="btn btn-secondary" onClick={() => pauseMut.mutate(row.info_hash)}>Pause</button>
                    )}
                    <button className="btn btn-secondary" onClick={() => removeMut.mutate({ infoHash: row.info_hash, deleteFiles: true })}>Remove</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      )}
    </div>
  );
}

function formatBytes(bps: number): string {
  if (!bps) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bps) / Math.log(1024));
  return `${(bps / 1024 ** i).toFixed(1)} ${sizes[Math.min(i, sizes.length - 1)]}`;
}

function formatEta(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}