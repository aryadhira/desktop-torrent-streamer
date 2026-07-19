// Cached/offline source fallback.
// Serves previously fetched movies from SQLite when all APIs fail.

import type { ITorrentSource, SourceHealth } from './torrent-source.interface.js';
import type { ListParams, Movie, MovieDetail } from '@shared/types';
import { buildMagnetUri } from '@shared/magnet';
import { downloadsRepo } from '../../db/repositories/downloads.repo.js';
import { getDb } from '../../db/database.js';

export class CachedSource implements ITorrentSource {
  readonly name = 'cache';
  readonly priority = 100; // Lowest priority - last resort
  private health: SourceHealth = {
    source: this.name,
    successCount: 0,
    failureCount: 0,
    lastSuccess: null,
    lastFailure: null,
    avgResponseTime: 0,
    isHealthy: true,
  };

  isEnabled(): boolean {
    return true;
  }

  async list(params: ListParams = {}): Promise<Movie[]> {
    const startTime = Date.now();
    try {
      const db = getDb();
      const rows = downloadsRepo.list(db);

      // Convert download rows to Movie format
      const movies: Movie[] = rows.map((row) => this.rowToMovie(row));

      // Apply filters
      let filtered = movies;

      if (params.query_term) {
        const term = params.query_term.toLowerCase();
        filtered = filtered.filter((m) =>
          m.title.toLowerCase().includes(term) ||
          m.title_long.toLowerCase().includes(term)
        );
      }

      if (params.genre) {
        // We don't have genres in cache, skip
      }

      // Apply sorting
      filtered = this.sortMovies(filtered, params.sort_by ?? 'date_added');

      // Apply pagination
      const page = params.page ?? 1;
      const limit = params.limit ?? 50;
      const start = (page - 1) * limit;
      filtered = filtered.slice(start, start + limit);

      this.recordSuccess(startTime);
      return filtered;
    } catch (err) {
      this.recordFailure(startTime, err);
      throw err;
    }
  }

  async detail(id: number | string): Promise<MovieDetail | null> {
    const startTime = Date.now();
    try {
      const db = getDb();
      const infoHash = typeof id === 'number' ? String(id) : id;
      const row = downloadsRepo.get(db, infoHash);

      if (!row) {
        this.recordFailure(startTime, new Error('Not found in cache'));
        return null;
      }

      const movie = this.rowToMovieDetail(row);
      this.recordSuccess(startTime);
      return movie;
    } catch (err) {
      this.recordFailure(startTime, err);
      throw err;
    }
  }

  async search(query: string, sortBy: ListParams['sort_by'] = 'year'): Promise<Movie[]> {
    if (!query.trim()) return this.list({ sort_by: sortBy, limit: 50 });

    return this.list({ query_term: query, sort_by: sortBy, limit: 50 });
  }

  async healthCheck(): Promise<boolean> {
    try {
      const db = getDb();
      const count = db.prepare('SELECT COUNT(*) as c FROM downloads').get() as { c: number };
      this.health.isHealthy = count.c > 0;
      return this.health.isHealthy;
    } catch {
      this.health.isHealthy = false;
      return false;
    }
  }

  getHealth(): SourceHealth {
    return { ...this.health };
  }

  dispose(): void {
    // No resources to clean up
  }

  // ── Private Methods ──

  private rowToMovie(row: { info_hash: string; title: string; save_path: string; status: string; total_bytes: number; downloaded_bytes: number; created_at: number; updated_at: number }): Movie {
    // Create a basic torrent file from the cached data
    const magnet = buildMagnetUri(row.info_hash, row.title);
    const torrentFile = {
      url: magnet,
      hash: row.info_hash,
      quality: '1080p',
      type: 'bluray',
      bits: 1080,
      size: this.formatBytes(row.total_bytes),
      size_bytes: row.total_bytes,
      peers: 0,
      seeds: 0,
      url_dl: magnet,
    };

    return {
      id: this.generateMovieId(row.info_hash),
      title: row.title,
      title_long: row.title,
      slug: this.slugify(row.title),
      year: new Date(row.created_at).getFullYear(),
      rating: 0,
      runtime: 0,
      genres: [],
      summary: 'Cached from previous download',
      description_full: 'This movie was previously downloaded and is available from local cache.',
      medium_cover_image: '',
      large_cover_image: '',
      background_image: '',
      torrents: [torrentFile],
      date_uploaded: new Date(row.created_at).toISOString(),
      like_count: 0,
    };
  }

  private rowToMovieDetail(row: { info_hash: string; title: string; save_path: string; status: string; total_bytes: number; downloaded_bytes: number; created_at: number; updated_at: number }): MovieDetail {
    const movie = this.rowToMovie(row);
    return {
      ...movie,
      cast: [],
      similar_movies: [],
    };
  }

  private sortMovies(movies: Movie[], sortBy: ListParams['sort_by'] = 'year'): Movie[] {
    const sorted = [...movies];
    switch (sortBy) {
      case 'year':
        sorted.sort((a, b) => b.year - a.year);
        break;
      case 'rating':
        sorted.sort((a, b) => b.rating - a.rating);
        break;
      case 'title':
        sorted.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case 'like_count':
        sorted.sort((a, b) => b.like_count - a.like_count);
        break;
      case 'date_added':
        sorted.sort((a, b) => new Date(b.date_uploaded).getTime() - new Date(a.date_uploaded).getTime());
        break;
    }
    return sorted;
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / k ** i).toFixed(1)} ${sizes[i]}`;
  }

  private generateMovieId(infoHash: string): number {
    // Generate deterministic ID from info hash
    let hash = 0;
    for (let i = 0; i < infoHash.length; i++) {
      hash = ((hash << 5) - hash) + infoHash.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % 1000000 + 1000000;
  }

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private recordSuccess(startTime: number): void {
    const responseTime = Date.now() - startTime;
    this.health.successCount++;
    this.health.lastSuccess = Date.now();
    this.health.avgResponseTime =
      (this.health.avgResponseTime * (this.health.successCount - 1) + responseTime) / this.health.successCount;
    this.health.isHealthy = true;
  }

  private recordFailure(startTime: number, err: unknown): void {
    this.health.failureCount++;
    this.health.lastFailure = Date.now();
    this.health.isHealthy = this.health.successCount > this.health.failureCount;
    console.error(`[${this.name}] Search failed:`, err);
  }
}