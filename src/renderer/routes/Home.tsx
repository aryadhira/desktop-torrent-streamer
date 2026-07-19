import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useYtsList } from '../api/client.js';
import type { Movie, ListParams } from '@shared/types';

const SORT_OPTIONS: { label: string; value: ListParams['sort_by'] }[] = [
  { label: 'Trending', value: 'like_count' },
  { label: 'Year', value: 'year' },
  { label: 'Rating', value: 'rating' },
  { label: 'Downloads', value: 'date_added' },
  { label: 'Title', value: 'title' },
];

const GENRES = ['Action', 'Adventure', 'Animation', 'Comedy', 'Drama', 'Horror', 'Romance', 'Sci-Fi', 'Thriller', 'Documentary'];

export default function Home() {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<ListParams['sort_by']>('like_count');
  const [genre, setGenre] = useState<string>('');

  const params: ListParams = {
    query_term: query || undefined,
    sort_by: sortBy,
    genre: genre || undefined,
    limit: 50,
  };
  const { data: movies, isLoading, error } = useYtsList(params);

  return (
    <div>
      <h1>Discover Movies</h1>

      {/* Search bar */}
      <div style={{ marginBottom: 20 }}>
        <input
          className="input"
          placeholder="Search movies..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 400 }}
        />
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <select className="input" style={{ maxWidth: 180 }} value={sortBy ?? ''} onChange={(e) => setSortBy(e.target.value as ListParams['sort_by'])}>
          {SORT_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select className="input" style={{ maxWidth: 180 }} value={genre} onChange={(e) => setGenre(e.target.value)}>
          <option value="">All Genres</option>
          {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
      </div>

      {/* Content */}
      {isLoading && <div className="spinner" />}
      {error && <p>Failed to load movies. Try again.</p>}

      {movies && movies.length === 0 && <p>No movies found.</p>}

      {movies && movies.length > 0 && (
        <div className="grid grid-cols-4">
          {movies.map((m: Movie) => (
            <Link key={m.id} to={`/detail/${m.id}`}>
              <div className="card movie-card">
                <img className="movie-poster" src={m.medium_cover_image} alt={m.title} loading="lazy" />
                <div className="movie-info">
                  <div className="movie-title">{m.title}</div>
                  <div className="movie-meta">
                    <span className="badge">{m.year}</span>
                    <span className="badge">{m.rating > 0 ? `${m.rating}/10` : ''}</span>
{m.torrents.length > 0 && (
  <span className="badge">{m.torrents.find((t: typeof m.torrents[0]) => t.quality === '1080p')?.quality ?? m.torrents[0].quality}</span>
)}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}