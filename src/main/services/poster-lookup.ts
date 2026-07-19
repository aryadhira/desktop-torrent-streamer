// Best-effort poster lookup for sources that don't provide artwork (e.g. Pirate Bay).
// Uses the free, keyless iTunes Search API. Never throws — callers get null on any failure.

import { net } from 'electron';

const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';

class LRUCache<K, V> {
  private map = new Map<K, V>();
  constructor(private capacity: number) {}

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value !== undefined) {
      this.map.delete(key);
      this.map.set(key, value);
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
}

interface ITunesResult {
  artworkUrl100?: string;
}

interface ITunesResponse {
  results: ITunesResult[];
}

const cache = new LRUCache<string, string | null>(200);

export async function lookupPoster(title: string, year: number | null): Promise<string | null> {
  const key = `${title.toLowerCase()}|${year ?? ''}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const result = (await lookupByEntity(title, 'movie')) ?? (await lookupByEntity(title, 'tvSeason'));
  cache.set(key, result);
  return result;
}

async function lookupByEntity(title: string, entity: 'movie' | 'tvSeason'): Promise<string | null> {
  try {
    const qs = new URLSearchParams({ term: title, entity, limit: '1' });
    const res = await net.fetch(`${ITUNES_SEARCH_URL}?${qs.toString()}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as ITunesResponse;
    const artwork = json.results?.[0]?.artworkUrl100;
    if (!artwork) return null;

    return artwork.replace('100x100bb', '600x600bb');
  } catch {
    return null;
  }
}
