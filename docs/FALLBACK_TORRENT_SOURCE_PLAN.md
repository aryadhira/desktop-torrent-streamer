# Fallback Torrent Source Implementation Plan

## Overview
Add automatic fallback functionality to the torrent source system. When the primary YTS.mx API is unavailable or fails, the application will automatically try alternative public APIs without requiring user authentication.

## Architecture

```
┌─────────────────────────────────────────┐
│         TorrentSourceManager           │
│  (Composite pattern with fallback)     │
├─────────────────────────────────────────┤
│  Primary: YTS.mx API (current)         │
│  Fallback 1: Public Torrent Search API  │
│  Fallback 2: Cached/Offline Mode        │
└─────────────────────────────────────────┘
```

## New Files to Create

### 1. `src/main/services/sources/torrent-source.interface.ts`
- Define abstract interface `ITorrentSource`
- Methods: `list()`, `detail()`, `search()`
- Consistent return types using shared `Movie` interface

### 2. `src/main/services/sources/yts-source.ts`
- Refactor existing `yts-client.ts` to implement `ITorrentSource`
- Keep all current functionality
- Add interface compliance

### 3. `src/main/services/sources/torrent-search-source.ts`
- Implement fallback using public torrent search APIs
- APIs to use (no auth required):
  - The Pirate Bay API (`apibay.org`)
  - 1337x API (if available)
  - Torrents.csv (public CSV dumps)
- Extract metadata from torrent titles using heuristics
- Generate magnet links from info hashes

### 4. `src/main/services/sources/cached-source.ts`
- Offline/cache fallback using SQLite stored data
- Serve previously fetched movies when all APIs fail

### 5. `src/main/services/torrent-source-manager.ts`
- Composite pattern implementation
- Automatic failover logic with timeout/retry
- Health monitoring for each source
- Cache invalidation logic

## Files to Modify

### 1. `src/shared/types.ts`
- Add `TorrentSource` enum/type for source identification
- Add `SourceHealth` interface for monitoring
- Ensure `Movie` interface is source-agnostic

### 2. `src/main/ipc/handlers.ts`
- Replace direct `getYTSClient()` calls with `TorrentSourceManager`
- Add source health/status endpoints if needed

### 3. `src/main/services/yts-client.ts`
- Refactor to implement `ITorrentSource` interface
- Maintain backward compatibility

### 4. `src/renderer/api/client.ts`
- Add source status hooks if needed
- Update queries to handle multi-source responses

## Fallback Logic

```
1. Try YTS.mx API (primary)
   ↓ (on timeout/error after 3 retries)
2. Try Public Torrent Search API
   - Search by title/year
   - Parse metadata from torrent name
   - Construct magnet links
   ↓ (on failure)
3. Try Cached/Offline Mode
   - Serve previously fetched data from SQLite
   ↓ (on cache miss)
4. Return error to user
```

## Public API Details (No Auth Required)

### Option A: The Pirate Bay API
- Endpoint: `https://apibay.org/q.php?q=<search_term>`
- Response: JSON array with `name`, `info_hash`, `seeders`, `leechers`, `num_files`, `size`, `added`
- Magnet construction: `magnet:?xt=urn:btih:<info_hash>&dn=<name>`
- Metadata extraction: Parse year, quality from torrent name

### Option B: 1337x API (if accessible)
- Endpoint varies, may need scraping
- Better metadata but less reliable

### Option C: Torrents.csv
- Endpoint: `https://torrents-csv.ml/search?q=<term>`
- Response: Pipe-delimited CSV
- Contains magnet links directly

## Metadata Extraction Strategy

For fallback sources lacking rich metadata:
1. **Title parsing**: Extract clean title from torrent name
2. **Year detection**: Regex patterns for year (1900-2099)
3. **Quality detection**: Look for 720p, 1080p, 2160p, BluRay, WEB-DL, etc.
4. **Size estimation**: Use provided size or default estimates
5. **Rating**: Default to 0 or extract from IMDB if available
6. **Poster**: Use placeholder or TMDB fallback (if available)

## Health Monitoring

Track success/failure rates per source:
```typescript
interface SourceHealth {
  source: TorrentSource;
  successCount: number;
  failureCount: number;
  lastSuccess: number;
  lastFailure: number;
  avgResponseTime: number;
}
```

## Implementation Steps

### Phase 1: Interface & Refactoring (Day 1)
1. Create `ITorrentSource` interface
2. Refactor YTS client to implement interface
3. Create `TorrentSourceManager` composite

### Phase 2: Fallback Implementation (Day 2-3)
1. Implement `TorrentSearchSource` with The Pirate Bay API
2. Add metadata extraction heuristics
3. Implement magnet link construction
4. Add cached source fallback

### Phase 3: Integration & Testing (Day 4)
1. Update IPC handlers to use source manager
2. Add health monitoring
3. Test failover scenarios
4. Error handling and user feedback

### Phase 4: Polish (Day 5)
1. Cache optimization
2. Performance tuning
3. Documentation
4. Edge case handling

## Configuration (Optional Future Enhancement)

Could add to settings:
```typescript
interface AppSettings {
  // ... existing settings
  preferred_source: 'auto' | 'yts' | 'torrent-search';
  fallback_enabled: boolean;
  cache_ttl_hours: number;
}
```

## Error Handling

1. **Network errors**: Retry with exponential backoff
2. **API changes**: Graceful degradation, log warnings
3. **Rate limiting**: Respect limits, queue requests
4. **Invalid data**: Skip malformed entries, continue with valid ones

## Testing Strategy

1. Unit tests for each source implementation
2. Integration tests for failover logic
3. Mock API responses for reliable testing
4. Load testing for performance
5. Offline mode testing

## Success Metrics

1. Movie list loads successfully with YTS down
2. Search works across multiple sources
3. Fallback completes within 5 seconds
4. No user-facing errors during failover
5. Cached data serves during extended outages

This plan provides automatic, seamless fallback using only public APIs without requiring user authentication or configuration.