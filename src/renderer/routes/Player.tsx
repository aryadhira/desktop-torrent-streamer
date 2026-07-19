import React, { useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDownloadsStore } from '../store/index.js';
import BackButton from '../components/BackButton.js';

export default function Player() {
  const { infoHash } = useParams<{ infoHash: string }>();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamUrl = infoHash ? sessionStorage.getItem(`stream_url:${infoHash}`) : null;
  const progress = useDownloadsStore((s) => s.progress[infoHash ?? '']);
  const repInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  // Report playback progress every 5s
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !infoHash) return;
    repInterval.current = setInterval(() => {
      if (!video.duration) return;
      window.api.reportPlayback(infoHash, video.currentTime, video.duration);
    }, 5000);
    return () => { if (repInterval.current) clearInterval(repInterval.current); };
  }, [infoHash]);

  if (!infoHash || !streamUrl) return <p>Invalid stream.</p>;

  return (
    <div className="player-wrap">
      <BackButton style={{ position: 'absolute', top: 16, left: 16, zIndex: 10 }} />
      <video
        ref={videoRef}
        src={streamUrl}
        controls
        autoPlay
        playsInline
        style={{ width: '100%', height: '100%' }}
        onEnded={() => navigate('/')}
      />
      {progress && (
        <div style={{ position: 'absolute', bottom: 60, left: 20, right: 20, color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem', display: 'flex', gap: 16 }}>
          <span>⬇ {formatBytes(progress.download_speed)}/s</span>
          <span>⬆ {formatBytes(progress.upload_speed)}/s</span>
          <span>Peers: {progress.num_peers}</span>
          <span>{Math.round(progress.progress * 100)}%</span>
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