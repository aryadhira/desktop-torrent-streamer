import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useYtsList } from '../api/client.js';
import { PLACEHOLDER_POSTER } from '../lib/poster.js';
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

const GENRES = ['Action', 'Adventure', 'Animation', 'Comedy', 'Drama', 'Horror', 'Romance', 'Sci-Fi', 'Thriller', 'Documentary', 'Porn'];

const getMaxSeeds = (movie: Movie) => 
  movie.torrents.length > 0 ? Math.max(...movie.torrents.map(t => t.seeds)) : 0;

const getMaxPeers = (movie: Movie) => 
  movie.torrents.length > 0 ? Math.max(...movie.torrents.map(t => t.peers)) : 0;

const SOURCE_OPTIONS: { id: 'auto' | 'yts' | 'torrent-search' | 'cache'; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'yts', label: 'YTS' },
  { id: 'torrent-search', label: 'Pirate Bay' },
  { id: 'cache', label: 'Cached' },
];

// Minimum characters before free-text search actually fires a query.
const SEARCH_MIN_CHARS = 3;
const SEARCH_DEBOUNCE_MS = 300;

export default function Home() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sortBy, setSortBy] = useState('seeds_desc');
  const [genre, setGenre] = useState<string>('');
  const [source, setSource] = useState<'auto' | 'yts' | 'torrent-search' | 'cache'>('auto');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Only trigger the search once the user has typed at least SEARCH_MIN_CHARS
  // characters, debounced so fast typing doesn't fire a request per keystroke.
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      setDebouncedQuery('');
      return;
    }
    if (trimmed.length < SEARCH_MIN_CHARS) return;

    const timer = setTimeout(() => setDebouncedQuery(trimmed), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const apiSortBy = useMemo(() => {
    if (sortBy === 'seeds_desc' || sortBy === 'peers_desc') {
      return 'like_count';
    }
    return sortBy;
  }, [sortBy]) as ListParams['sort_by'];

  const params: ListParams = {
    query_term: debouncedQuery || undefined,
    sort_by: apiSortBy,
    genre: genre || undefined,
    limit: 50,
    source: source === 'auto' ? undefined : source,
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
        {query.trim().length > 0 && query.trim().length < SEARCH_MIN_CHARS && (
          <p style={{ fontSize: '0.8rem', marginTop: 6 }}>
            Type at least {SEARCH_MIN_CHARS} characters to search...
          </p>
        )}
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

      {/* Source picker + view toggle */}
      <div style={{ display: 'flex', gap: 20, marginBottom: 20, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {SOURCE_OPTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`btn ${source === s.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setSource(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`btn ${viewMode === 'grid' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
          >
            ▦ Grid
          </button>
          <button
            type="button"
            className={`btn ${viewMode === 'list' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('list')}
            aria-label="List view"
          >
            ☰ List
          </button>
        </div>
      </div>

      {/* Content */}
      {isLoading && <div className="spinner" />}
      {error && <p>Failed to load movies. Try again.</p>}

      {!isLoading && sortedMovies.length === 0 && <p>No movies found.</p>}

      {sortedMovies.length > 0 && viewMode === 'grid' && (
        <div className="movie-grid">
          {sortedMovies.map((m: Movie) => (
            <Link key={m.id} to={`/detail/${m.id}`} state={{ movie: m }}>
              <div className="card movie-card">
                <img
                  className="movie-poster"
                  src={m.medium_cover_image || PLACEHOLDER_POSTER}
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

      {sortedMovies.length > 0 && viewMode === 'list' && (
        <div className="movie-list">
          {sortedMovies.map((m: Movie) => (
            <Link key={m.id} to={`/detail/${m.id}`} state={{ movie: m }}>
              <div className="card movie-list-item">
                <div className="movie-list-title">{m.title}</div>
                <div className="movie-list-meta">
                  <span className="badge">{m.year}</span>
                  <span className="badge">{m.rating > 0 ? `${m.rating}/10` : ''}</span>
                  {m.genres.length > 0 && <span className="movie-list-genres">{m.genres.join(', ')}</span>}
                  {m.torrents.length > 0 && (
                    <span className="badge">{getMaxSeeds(m)} seeds</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}