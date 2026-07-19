// YTS API client with in-memory LRU cache + fuzzy string matching.
// Source: yts.gg (yts.mx is unreachable in many regions; yts.am redirects to yts.gg).
//
// NOTE: This is kept for backwards compatibility. The new architecture uses
// TorrentSourceManager which provides automatic failover across multiple sources.
// Use getSourceManager() from torrent-source-manager.ts for the new API.

import type {
  ListParams,
  Movie,
  MovieDetail,
} from '@shared/types';
import { getSourceManager } from './torrent-source-manager.js';

const BASE_URL = 'https://yts.gg/api/v2';

export class YTSClient {
  private manager = getSourceManager();

  async list(params: ListParams = {}): Promise<Movie[]> {
    return this.manager.list(params);
  }

  async detail(id: number): Promise<MovieDetail> {
    const result = await this.manager.detail(id);
    if (!result) throw new Error('Movie not found');
    return result;
  }

  async search(queryTerm: string, sortBy: ListParams['sort_by'] = 'year'): Promise<Movie[]> {
    return this.manager.search(queryTerm, sortBy);
  }

  clearCache(): void {
    // No-op: caching is now handled by individual sources
  }
}

let _client: YTSClient | null = null;

export function getYTSClient(): YTSClient {
  if (!_client) _client = new YTSClient();
  return _client;
}

export function resetYTSClient(): void {
  _client = null;
}