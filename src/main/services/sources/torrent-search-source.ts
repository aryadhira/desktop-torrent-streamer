// Public torrent search source (fallback).
// Uses The Pirate Bay API (apibay.org) for torrent search with metadata extraction.

import { net } from 'electron';
import type { ITorrentSource, SourceHealth } from './torrent-source.interface.js';
import type { ListParams, Movie, MovieDetail, TorrentFile } from '@shared/types';
import { buildMagnetUri } from '@shared/magnet';
import { lookupPoster } from '../poster-lookup.js';

const PIRATE_BAY_API = 'https://apibay.org';
const POSTER_LOOKUP_CONCURRENCY = 4;

// apibay.org category ids.
const CATEGORY_HD_MOVIES = '207';
const CATEGORY_HD_TV = '208';

// apibay has no real movie-genre taxonomy (Action/Comedy/...), only broad
// content-type categories. Only genres with a genuine apibay category go
// here; everything else falls back to a best-effort keyword match against
// the free-text search (see `list()`).
const GENRE_CATEGORY_MAP: Record<string, string> = {
  Porn: '501', // "Movies (XXX)"
};

interface PirateBayResult {
  id: string;
  name: string;
  info_hash: string;
  leechers: string;
  seeders: string;
  num_files: string;
  size: string;
  username: string;
  added: string;
  category: string;
  imdb: string;
}

interface MetadataExtractor {
  title: string;
  year: number | null;
  quality: string;
  type: string;
}

export class TorrentSearchSource implements ITorrentSource {
  readonly name = 'torrent-search';
  readonly priority = 10; // Fallback source
  private userAgent = 'TorrentStream/0.1 (+https://example.local)';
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
    const rawQuery = (params.query_term ?? '').trim();
    const genre = params.genre?.trim();
    const category = genre ? GENRE_CATEGORY_MAP[genre] : undefined;
    // Genres with no apibay category equivalent are folded into the
    // free-text query as a best-effort keyword match.
    const effectiveQuery = genre && !category ? [rawQuery, genre].filter(Boolean).join(' ') : rawQuery;

    if (!effectiveQuery && !category) {
      return this.getPopularMovies();
    }

    return this.fetchByQuery(effectiveQuery, params.sort_by, category);
  }

  async detail(id: number | string): Promise<MovieDetail | null> {
    // For detail, we need to search by the ID (which could be info_hash or imdb)
    const searchTerm = typeof id === 'string' ? id : String(id);
    const results = await this.search(searchTerm, 'year');
    const movie = results[0];
    return movie ? { ...movie, cast: [], similar_movies: [] } : null;
  }

  async search(query: string, sortBy: ListParams['sort_by'] = 'year'): Promise<Movie[]> {
    if (!query.trim()) {
      // Return popular movies when no query
      return this.getPopularMovies();
    }
    return this.fetchByQuery(query.trim(), sortBy);
  }

  private async fetchByQuery(query: string, sortBy: ListParams['sort_by'] = 'year', category?: string): Promise<Movie[]> {
    const startTime = Date.now();
    try {
      const qs = new URLSearchParams();
      // apibay convention: q=0 combined with cat browses a category with no text query.
      qs.set('q', query || '0');
      if (category) qs.set('cat', category);

      const url = `${PIRATE_BAY_API}/q.php?${qs.toString()}`;
      const res = await net.fetch(url, {
        headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = (await res.json()) as PirateBayResult[];
      if (!Array.isArray(data) || data.length === 0) {
        return [];
      }

      const movies = await this.convertToMovies(data);
      this.recordSuccess(startTime);
      return this.sortMovies(movies, sortBy);
    } catch (err) {
      this.recordFailure(startTime, err);
      throw err;
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const url = `${PIRATE_BAY_API}/q.php?q=test`;
      const res = await net.fetch(url, {
        headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      const healthy = res.ok;
      this.health.isHealthy = healthy;
      return healthy;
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

  private async getPopularMovies(): Promise<Movie[]> {
    // Pull recent, category-scoped results (movies + TV) instead of stale hardcoded terms.
    const currentYear = new Date().getFullYear();
    const queries: { q: string; cat: string }[] = [
      { q: String(currentYear), cat: CATEGORY_HD_MOVIES },
      { q: String(currentYear - 1), cat: CATEGORY_HD_MOVIES },
      { q: String(currentYear), cat: CATEGORY_HD_TV },
      { q: 'season', cat: CATEGORY_HD_TV },
    ];
    const allMovies: Movie[] = [];

    for (const { q, cat } of queries) {
      try {
        const url = `${PIRATE_BAY_API}/q.php?q=${encodeURIComponent(q)}&cat=${cat}`;
        const res = await net.fetch(url, {
          headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });

        if (res.ok) {
          const data = (await res.json()) as PirateBayResult[];
          if (Array.isArray(data) && data.length > 0) {
            allMovies.push(...(await this.convertToMovies(data.slice(0, 25))));
          }
        }
      } catch {
        // Ignore individual query failures
      }
    }

    // Deduplicate by info_hash
    const seen = new Set<string>();
    return allMovies.filter((m) => {
      const hash = m.torrents[0]?.hash;
      if (!hash || seen.has(hash)) return false;
      seen.add(hash);
      return true;
    }).slice(0, 50);
  }

  private async convertToMovies(results: PirateBayResult[]): Promise<Movie[]> {
    const movies = results
      .filter((r) => r.info_hash && r.name && !this.isEmptyResultSentinel(r))
      .map((r) => this.convertResultToMovie(r))
      .filter((m): m is Movie => m !== null);

    await this.enrichWithPosters(movies);
    return movies;
  }

  // Best-effort poster enrichment via iTunes Search, bounded concurrency so a
  // slow/unresponsive lookup can't stall the whole list.
  private async enrichWithPosters(movies: Movie[]): Promise<void> {
    let cursor = 0;
    const workers = Array.from({ length: POSTER_LOOKUP_CONCURRENCY }, async () => {
      while (cursor < movies.length) {
        const movie = movies[cursor++];
        const poster = await lookupPoster(movie.title, movie.year || null);
        if (poster) {
          movie.medium_cover_image = poster;
          movie.large_cover_image = poster;
          movie.background_image = poster;
        }
      }
    });
    await Promise.all(workers);
  }

  // apibay.org returns a sentinel record instead of an empty array when a
  // query has no matches: id "0", name "No results returned", all-zero hash.
  private isEmptyResultSentinel(r: PirateBayResult): boolean {
    return r.id === '0' || /^0+$/.test(r.info_hash);
  }

  private convertResultToMovie(result: PirateBayResult): Movie | null {
    const infoHash = result.info_hash.toLowerCase();
    const meta = this.extractMetadata(result.name);

    if (!meta) return null;

    const sizeBytes = this.parseSize(result.size);
    const seeds = parseInt(result.seeders, 10) || 0;
    const peers = parseInt(result.leechers, 10) || 0;

    const magnet = buildMagnetUri(infoHash, result.name);
    const torrentFile: TorrentFile = {
      url: magnet,
      hash: infoHash,
      quality: meta.quality,
      type: meta.type,
      bits: this.qualityToBits(meta.quality),
      size: this.formatBytes(sizeBytes),
      size_bytes: sizeBytes,
      peers,
      seeds,
      url_dl: magnet,
    };

    // Generate a unique ID for the movie
    const movieId = this.generateMovieId(result.name);

    return {
      id: movieId,
      title: meta.title,
      title_long: `${meta.title} (${meta.year ?? ''})`.trim(),
      slug: this.slugify(meta.title),
      year: meta.year ?? new Date().getFullYear(),
      rating: 0, // Not available from PB
      runtime: 0,
      genres: [],
      summary: '',
      description_full: '',
      medium_cover_image: '',
      large_cover_image: '',
      background_image: '',
      torrents: [torrentFile],
      date_uploaded: new Date(parseInt(result.added, 10) * 1000).toISOString(),
      like_count: 0,
    };
  }

  private extractMetadata(name: string): MetadataExtractor | null {
    // Common patterns in torrent names:
    // "Movie.Title.2024.1080p.BluRay.x264-GROUP"
    // "Movie Title (2024) 1080p WEB-DL"
    // "Movie.Title.2024.2160p.WEB-DL.DDP5.1.H.265"

    // Remove common prefixes/suffixes
    let clean = name
      .replace(/\[[^\]]+\]/g, '') // Remove [brackets]
      .replace(/\([^)]+\)/g, '') // Remove (parentheses) temporarily
      .replace(/\b(1080p|720p|2160p|4k|480p|3d)\b/gi, '')
      .replace(/\b(bluray|web-dl|webdl|webrip|hdrip|bdrip|brrip|dvdrip|hdtv|web|hd)\b/gi, '')
      .replace(/\b(x264|x265|h264|h265|hevc|avc)\b/gi, '')
      .replace(/\b(aac|ac3|dts|ddp5\.1|ddp|truehd|atmos)\b/gi, '')
      .replace(/\b(remux|repack|proper|internal|limited|extended|unrated|director's?cut)\b/gi, '')
      .replace(/[-._]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Extract year (4 digits, 1900-2099)
    const yearMatch = clean.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? parseInt(yearMatch[0], 10) : null;

    // Remove year from clean title
    if (yearMatch) {
      clean = clean.replace(yearMatch[0], '').trim();
    }

    // Extract quality
    const qualityMatch = name.match(/\b(2160p|4k|1080p|720p|480p|3d)\b/i);
    const quality = qualityMatch ? qualityMatch[1].toUpperCase() : '1080p';

    // Extract type
    const typeMatch = name.match(/\b(bluray|web-dl|webdl|webrip|bdrip|brrip|dvdrip|hdtv)\b/i);
    const type = typeMatch ? typeMatch[1].toLowerCase().replace('webdl', 'web-dl') : 'bluray';

    // Clean title
    const title = clean
      .replace(/\s*\(/g, ' ')
      .replace(/\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!title || title.length < 2) return null;

    return { title, year, quality, type };
  }

  private parseSize(sizeStr: string): number {
    const num = parseFloat(sizeStr);
    if (isNaN(num)) return 0;

    const unit = sizeStr.replace(/[\d.]/g, '').trim().toUpperCase();
    const multipliers: Record<string, number> = {
      B: 1,
      KB: 1024,
      MB: 1024 ** 2,
      GB: 1024 ** 3,
      TB: 1024 ** 4,
    };
    return Math.round(num * (multipliers[unit] ?? 1));
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / k ** i).toFixed(1)} ${sizes[i]}`;
  }

  private qualityToBits(quality: string): number {
    const q = quality.toLowerCase();
    if (q.includes('2160') || q.includes('4k')) return 2160;
    if (q.includes('1080')) return 1080;
    if (q.includes('720')) return 720;
    if (q.includes('480')) return 480;
    return 1080;
  }

  private generateMovieId(title: string): number {
    // Simple hash-based ID generation
    let hash = 0;
    for (let i = 0; i < title.length; i++) {
      hash = ((hash << 5) - hash) + title.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % 1000000 + 1000000; // Ensure positive and > 1M
  }

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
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