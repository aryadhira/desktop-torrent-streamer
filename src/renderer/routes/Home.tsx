import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useYtsList } from '../api/client.js';
import type { Movie, ListParams } from '@shared/types';

const SORT_OPTIONS: { label: string; value: string }[] = [
  { label: 'Seeders ↓', value: 'seeds_desc' },
  { label: 'Leechers ↓', value: 'peers_desc' },
  { label: 'Trending', value: 'like_count' },
  { label: 'Year', value: 'year' },
  { label: 'Rating', value: 'rating' },
  { label: 'Downloads', value: 'date_added' },
  { label: 'Title', value: 'title' },
];

const GENRES = ['Action', 'Adventure', 'Animation', 'Comedy', 'Drama', 'Horror', 'Romance', 'Sci-Fi', 'Thriller', 'Documentary'];

const getMaxSeeds = (movie: Movie) => 
  movie.torrents.length > 0 ? Math.max(...movie.torrents.map(t => t.seeds)) : 0;

const getMaxPeers = (movie: Movie) => 
  movie.torrents.length > 0 ? Math.max(...movie.torrents.map(t => t.peers)) : 0;

const PLACEHOLDER_POSTER = 
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMmUyZTNlIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJzYW5zLXNlcmlmIiBmb250LXNpemU9IjE0IiBmaWxsPSIjOGE4YWEwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBkb21pbmFudC1iYXNlbGluZT0ibWlkZGxlIj5Ob3QgQXZhaWxhYmxlPC90ZXh0Pjwvc3ZnPg==';

export default function Home() {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('seeds_desc');
  const [genre, setGenre] = useState<string>('');

  const apiSortBy = useMemo(() => {
    if (sortBy === 'seeds_desc' || sortBy === 'peers_desc') {
      return 'like_count';
    }
    return sortBy;
  }, [sortBy]) as ListParams['sort_by'];

  const params: ListParams = {
    query_term: query || undefined,
    sort_by: apiSortBy,
    genre: genre || undefined,
    limit: 50,
  };
  const { data: movies, isLoading, error } = useYtsList(params);

  const sortedMovies = useMemo(() => {
    if (!movies) return [];
    if (sortBy === 'seeds_desc') {
      return [...movies].sort((a, b) => getMaxSeeds(b) - getMaxSeeds(a));
    }
    if (sortBy === 'peers_desc') {
      return [...movies].sort((a, b) => getMaxPeers(b) - getMaxPeers(a));
    }
    return movies;
  }, [movies, sortBy]);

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
        <select className="input" style={{ maxWidth: 180 }} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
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

      {!isLoading && sortedMovies.length === 0 && <p>No movies found.</p>}

      {sortedMovies.length > 0 && (
        <div className="grid grid-cols-4">
          {sortedMovies.map((m: Movie) => (
            <Link key={m.id} to={`/detail/${m.id}`} state={{ movie: m }}>
              <div className="card movie-card">
                <img
                  className="movie-poster"
                  src={m.medium_cover_image}
                  alt={m.title}
                  loading="lazy"
                  onError={(e) => { e.currentTarget.src = PLACEHOLDER_POSTER; }}
                />
                <div className="movie-info">
                  <div className="movie-title">{m.title}</div>
                  <div className="movie-meta">
                    <span className="badge">{m.year}</span>
                    <span className="badge">{m.rating > 0 ? `${m.rating}/10` : ''}</span>
                    {m.torrents.length > 0 && (
                      <span className="badge">{getMaxSeeds(m)} seeds</span>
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