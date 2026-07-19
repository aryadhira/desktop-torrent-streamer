import React from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useYtsDetail, useTorrentAdd } from '../api/client.js';
import { PLACEHOLDER_POSTER } from '../lib/poster.js';
import { buildMagnetUri } from '@shared/magnet';
import type { Movie, MovieDetail } from '@shared/types';

export default function Detail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const movieFromState = location.state?.movie as Movie | undefined;

  const movieId = id ? Number(id) : null;
  const shouldFetch = !!movieId && !movieFromState;

  const { data: movieDetail, isLoading, error } = useYtsDetail(shouldFetch ? movieId : null);
  const movie = movieDetail ?? movieFromState;
  const addMut = useTorrentAdd();

  const handleStream = (m: Movie | MovieDetail) => {
    const torrents = [...m.torrents].sort((a, b) => {
      const q = { '2160p': 4, '1080p': 3, '720p': 2, '480p': 1 };
      return (q[b.quality as keyof typeof q] || 0) - (q[a.quality as keyof typeof q] || 0);
    });
    const best = torrents[0];
    if (!best || !best.hash) return;

    const magnet = buildMagnetUri(best.hash, m.title);

    addMut.mutate({ magnet, title: m.title }, {
      onSuccess: (res) => {
        sessionStorage.setItem(`stream_url:${res.info_hash}`, res.stream_url.url);
        navigate(`/player/${res.info_hash}`);
      },
      onError: (err) => {
        console.error('[Detail] Stream failed:', err);
      },
    });
  };

  if (isLoading) return <div className="spinner" />;
  if (error && !movie) return <p>Failed to load movie details.</p>;
  if (!movie) return <p>Movie not found.</p>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 32, maxWidth: 1200 }}>
      <img
        src={movie.large_cover_image || PLACEHOLDER_POSTER}
        alt={movie.title}
        style={{ borderRadius: 'var(--radius)', aspectRatio: '2/3', objectFit: 'cover', background: 'var(--border)' }}
        onError={(e) => { e.currentTarget.src = PLACEHOLDER_POSTER; }}
      />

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
          {addMut.isError && (
            <p style={{ color: '#ff4655', fontSize: '0.85rem' }}>Stream failed. Check console for details.</p>
          )}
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