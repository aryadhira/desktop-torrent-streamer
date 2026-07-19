// Abstract interface for torrent sources.
// All implementations (YTS, Pirate Bay, cached, etc.) must comply with this contract.

import type { ListParams, Movie, MovieDetail } from '@shared/types';

export interface ITorrentSource {
  /** Unique identifier for this source */
  readonly name: string;

  /** Priority for ordering (lower = higher priority). Primary sources should be 0-10. */
  readonly priority: number;

  /** Whether this source is currently enabled and can be used */
  isEnabled(): boolean;

  /** Fetch a list of movies with optional filters */
  list(params?: ListParams): Promise<Movie[]>;

  /** Fetch detailed information for a specific movie */
  detail(id: number | string): Promise<MovieDetail | null>;

  /** Search for movies by query term */
  search(query: string, sortBy?: ListParams['sort_by']): Promise<Movie[]>;

  /** Optional health check - returns true if source is responsive */
  healthCheck?(): Promise<boolean>;

  /** Clean up resources (caches, intervals, etc.) */
  dispose?(): void;
}

export interface SourceHealth {
  source: string;
  successCount: number;
  failureCount: number;
  lastSuccess: number | null;
  lastFailure: number | null;
  avgResponseTime: number;
  isHealthy: boolean;
}
