// ── YTS API Response Shapes ──────────────────────────────────────────

export interface TorrentFile {
  url: string;
  hash: string;
  quality: string;
  type: string;           // "bluray" | "web" | "dvd"
  bits: number;           // 720 | 1080 | 2160
  size: string;           // "1.5 GB"
  size_bytes: number;
  peers: number;
  seeds: number;
  url_dl: string;
}

export interface Movie {
  id: number;
  title: string;
  title_long: string;
  slug: string;
  year: number;
  rating: number;
  runtime: number;
  genres: string[];
  summary: string;
  description_full: string;
  medium_cover_image: string;
  large_cover_image: string;
  background_image: string;
  torrents: TorrentFile[];
  date_uploaded: string;
  like_count: number;
}

export interface MovieDetail extends Movie {
  cast: { name: string; character: string; url: string }[];
  similar_movies: Movie[];
}

export interface YTSListResponse {
  status: string;
  status_message: string;
  data: {
    movie_count: number;
    limit: number;
    page_number: number;
    movies: Movie[];
  };
}

export interface YTSDetailResponse {
  status: string;
  data: {
    movie: MovieDetail;
  };
}

export interface ListParams {
  query_term?: string;
  genre?: string;
  sort_by?: 'title' | 'year' | 'rating' | 'like_count' | 'date_added';
  order_by?: 'desc' | 'asc';
  page?: number;
  limit?: number;
  /** Force a single torrent source instead of the default priority/failover chain. */
  source?: 'yts' | 'torrent-search' | 'cache';
}

// ── Torrent / Download State ────────────────────────────────────────

export type DownloadStatus = 'downloading' | 'paused' | 'completed' | 'error';

export interface DownloadRow {
  info_hash: string;
  title: string;
  save_path: string;
  status: DownloadStatus;
  total_bytes: number;
  downloaded_bytes: number;
  created_at: number;
  updated_at: number;
}

export interface ProgressTick {
  info_hash: string;
  download_speed: number;
  upload_speed: number;
  progress: number;       // 0–1
  num_peers: number;
  total_bytes: number;
  downloaded_bytes: number;
  time_remaining: number; // seconds, -1 = Infinity
  status: DownloadStatus;
}

// ── Playback ────────────────────────────────────────────────────────

export interface PlaybackState {
  info_hash: string;
  last_position_seconds: number;
  total_duration_seconds: number;
  updated_at: number;
}

// ── Settings ────────────────────────────────────────────────────────

export interface AppSettings {
  download_dir: string;
  max_download_speed: number;   // bytes/s, 0 = unlimited
  max_upload_speed: number;
  max_peers: number;
  theme: 'system' | 'dark' | 'light';
}

// ── Stream Server ───────────────────────────────────────────────────

export interface StreamUrl {
  url: string;   // http://127.0.0.1:PORT/stream/:infoHash
  port: number;
}

export interface AddTorrentResult {
  info_hash: string;
  title: string;
  stream_url: StreamUrl;
}
