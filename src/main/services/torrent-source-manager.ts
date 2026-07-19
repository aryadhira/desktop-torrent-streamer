// TorrentSourceManager — Composite/facade that manages multiple sources with automatic failover.
// Tries sources in priority order (lowest priority number first).
// YTS (0) → TorrentSearch (10) → Cached (100).

import type { ITorrentSource, SourceHealth } from './sources/torrent-source.interface.js';
import type { ListParams, Movie, MovieDetail } from '@shared/types';
import { YTSSource } from './sources/yts-source.js';
import { TorrentSearchSource } from './sources/torrent-search-source.js';
import { CachedSource } from './sources/cached-source.js';

const FAILOVER_TIMEOUT_MS = 8000;
const MAX_FAILOVER_ATTEMPTS = 2;

export class TorrentSourceManager {
  private sources: ITorrentSource[];
  private isInitialized = false;

  constructor() {
    // Sources in priority order (lowest priority first)
    this.sources = [
      new YTSSource(),           // priority 0 — primary
      new TorrentSearchSource(), // priority 10 — fallback 1
      new CachedSource(),        // priority 100 — fallback 2
    ];
    this.sources.sort((a, b) => a.priority - b.priority);
  }

  /** Initialize all sources (lazy init) */
  init(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;
    console.info('[SourceManager] Initialized with sources:', this.sources.map((s) => s.name).join(', '));
  }

  /** Get all registered sources */
  getSources(): ITorrentSource[] {
    return [...this.sources];
  }

  /** Execute a list operation across all sources with failover */
  async list(params: ListParams = {}): Promise<Movie[]> {
    const startTime = Date.now();
    const candidates = params.source
      ? this.sources.filter((s) => s.name === params.source)
      : this.sources;

    if (params.source && candidates.length === 0) {
      throw new Error(`[SourceManager] Unknown source '${params.source}'`);
    }

    for (let i = 0; i < candidates.length; i++) {
      const source = candidates[i];
      if (!source.isEnabled()) continue;

      console.info(`[SourceManager] Trying source '${source.name}' for list (attempt ${i + 1})`);

      try {
        const movies = await this.executeWithTimeout(
          () => source.list(params),
          FAILOVER_TIMEOUT_MS,
        );

        if (movies && movies.length > 0) {
          console.info(
            `[SourceManager] Source '${source.name}' returned ${movies.length} movies in ${Date.now() - startTime}ms`,
          );
          return movies;
        }

        console.warn(`[SourceManager] Source '${source.name}' returned empty list, trying next...`);
      } catch (err) {
        console.error(`[SourceManager] Source '${source.name}' failed:`, err);
        if (i >= MAX_FAILOVER_ATTEMPTS) break;
      }
    }

    throw new Error(
      `[SourceManager] All sources failed for list operation after ${candidates.length} attempts`,
    );
  }

  /** Execute a detail operation across sources with failover */
  async detail(id: number | string): Promise<MovieDetail | null> {
    for (let i = 0; i < this.sources.length; i++) {
      const source = this.sources[i];
      if (!source.isEnabled()) continue;

      console.info(`[SourceManager] Trying source '${source.name}' for detail ${id}`);

      try {
        const movie = await this.executeWithTimeout(
          () => source.detail(id),
          FAILOVER_TIMEOUT_MS,
        );

        if (movie) {
          console.info(`[SourceManager] Source '${source.name}' returned detail for ${id}`);
          return movie;
        }

        console.warn(`[SourceManager] Source '${source.name}' returned null detail, trying next...`);
      } catch (err) {
        console.error(`[SourceManager] Source '${source.name}' detail failed:`, err);
        if (i >= MAX_FAILOVER_ATTEMPTS) break;
      }
    }

    return null; // All sources failed
  }

  /** Execute a search operation across sources with failover */
  async search(query: string, sortBy: ListParams['sort_by'] = 'year'): Promise<Movie[]> {
    if (!query.trim()) return this.list({ sort_by: sortBy, limit: 50 });

    for (let i = 0; i < this.sources.length; i++) {
      const source = this.sources[i];
      if (!source.isEnabled()) continue;

      console.info(`[SourceManager] Trying source '${source.name}' for search '${query}'`);

      try {
        const movies = await this.executeWithTimeout(
          () => source.search(query, sortBy),
          FAILOVER_TIMEOUT_MS,
        );

        if (movies && movies.length > 0) {
          console.info(
            `[SourceManager] Source '${source.name}' returned ${movies.length} results for '${query}'`,
          );
          return movies;
        }

        console.warn(`[SourceManager] Source '${source.name}' returned empty search, trying next...`);
      } catch (err) {
        console.error(`[SourceManager] Source '${source.name}' search failed:`, err);
        if (i >= MAX_FAILOVER_ATTEMPTS) break;
      }
    }

    return []; // All sources failed, return empty
  }

  /** Get health status for all sources */
  async getHealth(): Promise<SourceHealth[]> {
    const healthStatus: SourceHealth[] = [];

    for (const source of this.sources) {
      let isHealthy = true;

      if (source.healthCheck) {
        try {
          isHealthy = await this.executeWithTimeout(
            () => source.healthCheck!(),
            5000,
          );
        } catch {
          isHealthy = false;
        }
      }

      healthStatus.push({
        source: source.name,
        successCount: 0, // Tracked internally by sources
        failureCount: 0,
        lastSuccess: null,
        lastFailure: null,
        avgResponseTime: 0,
        isHealthy,
      });
    }

    return healthStatus;
  }

  /** Clean up all sources */
  dispose(): void {
    for (const source of this.sources) {
      if (source.dispose) {
        source.dispose();
      }
    }
    console.info('[SourceManager] All sources disposed');
  }

  // ── Private Methods ──

  /** Execute a function with a timeout */
  private async executeWithTimeout<T>(
    fn: () => Promise<T>,
    timeoutMs: number,
  ): Promise<T> {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`Operation timed out after ${timeoutMs}ms`)), timeoutMs);
    });

    return Promise.race([fn(), timeoutPromise]);
  }
}

let _manager: TorrentSourceManager | null = null;

export function getSourceManager(): TorrentSourceManager {
  if (!_manager) {
    _manager = new TorrentSourceManager();
    _manager.init();
  }
  return _manager;
}

export function resetSourceManager(): void {
  if (_manager) {
    _manager.dispose();
    _manager = null;
  }
}