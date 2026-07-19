import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useYtsDetail, useTorrentAdd } from '../api/client.js';
import type { MovieDetail } from '@shared/types';

export default function Detail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: movie, isLoading, error } = useYtsDetail(id ? Number(id) : null);
  const addMut = useTorrentAdd();

  if (isLoading) return <div className="spinner" />;
  if (error || !movie) return <p>Movie not found.</p>;

  const handleStream = (m: MovieDetail) => {
    // Pick best quality torrent (1080p if available, else 720p)
    const torrents = [...m.torrents].sort((a, b) => {
      const q = { '2160p': 4, '1080p': 3, '720p': 2, '480p': 1 };
      return (q[b.quality as keyof typeof q] || 0) - (q[a.quality as keyof typeof q] || 0);
    });
    const best = torrents[0];
    if (!best) return;

    addMut.mutate({ magnet: best.url, title: m.title }, {
      onSuccess: (res) => {
        sessionStorage.setItem(`stream_url:${res.info_hash}`, res.stream_url.url);
        navigate(`/player/${res.info_hash}`);
      },
    });
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 32, maxWidth: 1200 }}>
      <img src={movie.large_cover_image} alt={movie.title} style={{ borderRadius: 'var(--radius)', aspectRatio: '2/3', objectFit: 'cover', background: 'var(--border)' }} />

      <div>
        <h1>{movie.title_long || movie.title}</h1>
        <div style={{ display: 'flex', gap: 16, marginBottom: 16, flexWrap: 'wrap', color: 'var(--muted)', fontSize: '0.9rem' }}>
          <span>{movie.year}</span>
          <span>⭐ {movie.rating}/10</span>
          <span>{movie.runtime} min</span>
          <span>{movie.genres.join(', ')}</span>
        </div>

        <p style={{ marginBottom: 20, lineHeight: 1.6 }}>{movie.description_full || movie.summary}</p>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary"
            onClick={() => handleStream(movie)}
            disabled={addMut.isPending}
          >
            {addMut.isPending ? 'Preparing...' : '▶ Stream Now'}
          </button>
        </div>

        <h2 style={{ marginTop: 32 }}>Available Qualities</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          {movie.torrents.map((t) => (
            <span key={t.hash} className="badge" style={{ padding: '8px 12px' }}>
              {t.quality} · {t.type} · {t.size} · {t.seeds} seeds / {t.peers} peers
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}