# Bug Fix & Improvement Plan

## Overview
Three improvements for the TorrentStream Desktop application:
1. Sort torrent list by seeder/leecher count
2. Fallback torrent poster images
3. Ensure proportional card sizing

---

## 1. Sort Torrent List by Seeder/Leecher

### Current State
- `Home.tsx` uses YTS API sorting options: `like_count`, `year`, `rating`, `date_added`, `title`
- YTS API does not support sorting by seeds/peers
- Movie data includes `torrents[].seeds` and `torrents[].peers` fields

### Files to Modify
- `src/renderer/routes/Home.tsx` - Add sort options + client-side sorting
- `src/renderer/api/client.ts` - Ensure raw movie data passed through

### Implementation
```tsx
// Home.tsx - Extended sort options
const SORT_OPTIONS = [
  { label: 'Seeders ↓', value: 'seeds_desc' },
  { label: 'Leechers ↓', value: 'peers_desc' },
  { label: 'Trending', value: 'like_count' },
  { label: 'Year', value: 'year' },
  { label: 'Rating', value: 'rating' },
  { label: 'Downloads', value: 'date_added' },
  { label: 'Title', value: 'title' },
];

// Client-side sort using max seeds/peers across qualities
const getMaxSeeds = (movie: Movie) => 
  Math.max(...movie.torrents.map(t => t.seeds));
const getMaxPeers = (movie: Movie) => 
  Math.max(...movie.torrents.map(t => t.peers));

const sortedMovies = useMemo(() => {
  if (sortBy === 'seeds_desc') 
    return [...movies].sort((a, b) => getMaxSeeds(b) - getMaxSeeds(a));
  if (sortBy === 'peers_desc') 
    return [...movies].sort((a, b) => getMaxPeers(b) - getMaxPeers(a));
  return movies;
}, [movies, sortBy]);
```

### Priority: High

---

## 2. Fallback Torrent Poster Images

### Current State
- `Home.tsx:66` renders `<img src={m.medium_cover_image}>` with no error handling
- Failed image loads show broken image icon

### Files to Modify
- `src/renderer/routes/Home.tsx` - Add `onError` handler
- Create placeholder asset or use inline SVG

### Implementation Option A: Local Placeholder Asset
```bash
# Create placeholder
src/renderer/assets/placeholder-poster.svg
```

```tsx
// Home.tsx
<img 
  className="movie-poster" 
  src={m.medium_cover_image} 
  alt={m.title} 
  loading="lazy"
  onError={(e) => { e.currentTarget.src = '/assets/placeholder-poster.svg'; }}
/>
```

### Implementation Option B: Inline SVG Data URI (No Asset Needed)
```tsx
// Home.tsx
const PLACEHOLDER_POSTER = 
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMmUyZTNlIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJzYW5zLXNlcmlmIiBmb250LXNpemU9IjE0IiBmaWxsPSIjOGE4YWEwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBkb21pbmFudC1iYXNlbGluZT0ibWlkZGxlIj5Ob3QgQXZhaWxhYmxlPC90ZXh0Pjwvc3ZnPg==';

<img 
  className="movie-poster" 
  src={m.medium_cover_image} 
  alt={m.title} 
  loading="lazy"
  onError={(e) => { e.currentTarget.src = PLACEHOLDER_POSTER; }}
/>
```

### Priority: High

---

## 3. Proportional Card Sizing

### Current State
- `styles.css:81` has `.movie-poster { aspect-ratio: 2/3; object-fit: cover; }`
- Grid uses `grid-template-columns: repeat(4, 1fr)` with responsive breakpoints
- Cards should maintain uniform height due to fixed poster aspect ratio

### Verification Checklist
- [ ] Verify cards render at uniform height across different title lengths
- [ ] Check `.movie-title` truncation prevents height variation
- [ ] Ensure grid items stretch to equal height (default `align-items: stretch`)
- [ ] Add `min-height` to `.card` if needed for consistency

### Potential Fix (if inconsistency found)
```css
/* styles.css */
.movie-card { 
  cursor: pointer; 
  display: flex; 
  flex-direction: column; 
  min-height: 100%; 
}

.movie-info { 
  padding: 12px; 
  flex-shrink: 0; 
}
```

### Priority: Medium

---

## Execution Order

| Phase | Task | Files | Est. Time |
|-------|------|-------|-----------|
| 1 | Add seeder/leecher sort options + client sorting | `Home.tsx` | 30 min |
| 2 | Add image fallback handler + placeholder | `Home.tsx` + asset | 20 min |
| 3 | Verify card proportions, fix if needed | `styles.css` | 15 min |

---

## Testing
1. **Sorting**: Verify "Seeders ↓" and "Leechers ↓" options appear and reorder list correctly
2. **Fallback**: Disconnect network, verify placeholder shows for failed images
3. **Cards**: Resize window, verify cards maintain uniform height at all breakpoints