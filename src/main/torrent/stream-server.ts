// Local HTTP Range server for streaming torrent content to HTML5 video element.
// Binds to 127.0.0.1:0 (ephemeral port) and serves /stream/:infoHash with Range support.

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { once } from 'node:events';
import { extname } from 'node:path';
import type { Torrent, TorrentFile } from 'webtorrent';
import { getEngine } from './engine.js';

const MIME_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
};

interface StreamServer {
  url: string;
  close(): Promise<void>;
}

function parseRange(
  header: string | undefined,
  totalSize: number,
): { start: number; end: number } | null {
  if (!header || !header.startsWith('bytes=')) return null;
  const parts = header.slice(6).split('-');
  const start = parseInt(parts[0], 10);
  const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
    return null;
  }
  return { start, end: Math.min(end, totalSize - 1) };
}

function contentTypeForFile(fileName: string): string {
  const ext = extname(fileName).toLowerCase();
  return MIME_TYPES[ext] ?? 'application/octet-stream';
}

async function getTorrentById(infoHash: string): Promise<Torrent | null> {
  return getEngine().getClient().get(infoHash);
}

export async function createStreamServer(infoHash: string): Promise<StreamServer> {
  const torrent = await getTorrentById(infoHash);
  if (!torrent) {
    throw new Error(`Torrent not found: ${infoHash}`);
  }

  const file = pickMainFile(torrent);

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith(`/stream/${infoHash}`)) {
      res.writeHead(404);
      res.end();
      return;
    }

    const range = parseRange(req.headers.range, file.length);

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentTypeForFile(file.name));
    res.setHeader('Content-Length', range ? range.end - range.start + 1 : file.length);

    if (range) {
      res.writeHead(206, {
        'Content-Range': `bytes ${range.start}-${range.end}/${file.length}`,
      });
      if (req.method === 'HEAD') { res.end(); return; }

      try {
        const stream = file.createReadStream({ start: range.start, end: range.end });
        stream.on('error', (err: Error) => {
          if (!res.writableEnded) {
            console.error('[StreamServer] read error', err);
            res.destroy();
          }
        });
        stream.pipe(res);
      } catch (err: unknown) {
        console.error('[StreamServer] createReadStream error', err);
        if (!res.writableEnded) { res.writeHead(500); res.end(); }
      }
    } else {
      res.writeHead(200);
      if (req.method === 'HEAD') { res.end(); return; }

      try {
        const stream = file.createReadStream();
        stream.on('error', (err: Error) => {
          if (!res.writableEnded) {
            console.error('[StreamServer] read error', err);
            res.destroy();
          }
        });
        stream.pipe(res);
      } catch (err: unknown) {
        console.error('[StreamServer] createReadStream error', err);
        if (!res.writableEnded) { res.writeHead(500); res.end(); }
      }
    }
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind stream server');
  }
  const port = addr.port;
  const url = `http://127.0.0.1:${port}/stream/${infoHash}`;

  return {
    url,
    close(): Promise<void> {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

function pickMainFile(torrent: Torrent): TorrentFile {
  const videoFiles = torrent.files.filter(
    (f: TorrentFile) => /\.(mp4|mkv|webm|avi|mov|flv|m4v)$/i.test(f.name),
  );
  if (videoFiles.length > 0) {
    return videoFiles.reduce((a: TorrentFile, b: TorrentFile) => (a.length > b.length ? a : b));
  }
  return torrent.files.reduce((a: TorrentFile, b: TorrentFile) => (a.length > b.length ? a : b));
}

// Helper used by IPC handler
export function getStreamUrl(infoHash: string): Promise<string> {
  return createStreamServer(infoHash).then((s) => s.url);
}