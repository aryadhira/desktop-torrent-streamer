// YTS.mx API source implementation.
// Wraps existing YTS client functionality with the ITorrentSource interface.

import { net } from 'electron';
import type { ITorrentSource } from './torrent-source.interface.js';
import type { ListParams, Movie, MovieDetail, YTSListResponse, YTSDetailResponse } from '@shared/types';

// yts.am 301-redirects here; yts.gg is the current live domain (both
// API responses and poster/cover image assets are served from it).
const BASE_URL = 'https://yts.gg/api/v2';

class LRUCache<K, V> {
  private map = new Map<K, V>();
  constructor(private capacity: number) {}

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value !== undefined) {
      this.map.delete(key);
      this.map.set(key, value); // move to end (most recently used)
    }
    return value;
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.capacity) {
      const firstKey = this.map.keys().next().value;
      if (firstKey !== undefined) this.map.delete(firstKey);
    }
    this.map.set(key, value);
  }

  clear(): void { this.map.clear(); }
  size(): number { return this.map.size; }
}

export class YTSSource implements ITorrentSource {
  readonly name = 'yts';
  readonly priority = 0; // Primary source
  private listCache = new LRUCache<string, Movie[]>(20);
  private detailCache = new LRUCache<number | string, MovieDetail>(50);
  // A real browser UA is required: yts.am sits behind Cloudflare bot
  // protection that blocks Node's fetch (undici) TLS fingerprint and
  // non-browser User-Agent strings outright.
  private userAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  isEnabled(): boolean {
    return true; // YTS is always enabled unless explicitly disabled
  }

  async list(params: ListParams = {}): Promise<Movie[]> {
    const key = this.cacheKey(params);
    const cached = this.listCache.get(key);
    if (cached) return cached;

    const qs = new URLSearchParams();
    if (params.query_term) qs.set('query_term', params.query_term);
    if (params.genre) qs.set('genre', params.genre);
    if (params.sort_by) qs.set('sort_by', params.sort_by);
    if (params.order_by) qs.set('order_by', params.order_by);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));

    const url = `${BASE_URL}/list_movies.json?${qs.toString()}`;
    const res = await this.fetchWithRetry(url, 3);
    const json = (await res.json()) as YTSListResponse;
    if (json.status !== 'ok') {
      throw new Error(`YTS list failed: ${json.status_message ?? 'unknown'}`);
    }
    const movies = json.data.movies ?? [];
    this.listCache.set(key, movies);
    return movies;
  }

  async detail(id: number | string): Promise<MovieDetail | null> {
    const numericId = typeof id === 'string' ? parseInt(id, 10) : id;
    if (isNaN(numericId)) return null;

    const cached = this.detailCache.get(numericId);
    if (cached) return cached;

    const url = `${BASE_URL}/movie_details.json?movie_id=${numericId}`;
    const res = await this.fetchWithRetry(url, 3);
    const json = (await res.json()) as YTSDetailResponse;
    if (json.status !== 'ok' || !json.data?.movie) {
      return null;
    }
    this.detailCache.set(numericId, json.data.movie);
    return json.data.movie;
  }

  async search(query: string, sortBy: ListParams['sort_by'] = 'year'): Promise<Movie[]> {
    const trimmed = query.trim();
    if (!trimmed) return this.list({ sort_by: sortBy, limit: 50 });
    const remote = await this.list({ query_term: trimmed, sort_by: sortBy, limit: 50 });
    return this.fuzzyRank(remote, trimmed);
  }

  async healthCheck(): Promise<boolean> {
    try {
      const url = `${BASE_URL}/list_movies.json?limit=1`;
      const res = await net.fetch(url, {
        headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  dispose(): void {
    this.listCache.clear();
    this.detailCache.clear();
  }

  // ── Internals ──

  private cacheKey(p: ListParams): string {
    return JSON.stringify(p);
  }

  private async fetchWithRetry(url: string, attempts: number): Promise<Response> {
    let lastErr: unknown = null;
    for (let i = 0; i < attempts; i++) {
      try {
        const res = await net.fetch(url, {
          headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res;
      } catch (err) {
        lastErr = err;
        await sleep(250 * (i + 1));
      }
    }
    throw new Error(`YTS request failed: ${String(lastErr)}`);
  }

  private fuzzyRank(movies: Movie[], query: string): Movie[] {
    const q = query.toLowerCase();
    return movies
      .map((m) => {
        const title = m.title.toLowerCase();
        const slug = m.slug.toLowerCase();
        let score = 0;
        if (title.startsWith(q)) score += 100;
        if (title.includes(q)) score += 50;
        if (slug.includes(q)) score += 25;
        score -= Math.min(40, levenshtein(q, title.slice(0, q.length + 2)));
        return { movie: m, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.movie);
  }
}

// ── Utility functions ──

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function levenshtein(a: string, b: string): number {
  a = a.toLowerCase();
  b = b.toLowerCase();
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[n][m];
}
