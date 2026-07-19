// Type declarations for modules without built-in types

declare module 'webtorrent-hybrid' {
  import WebTorrent from 'webtorrent';
  export = WebTorrent;
}

declare module 'webtorrent' {
  import { EventEmitter } from 'node:events';

  export interface TorrentFile {
    name: string;
    length: number;
    path: string;
    createReadStream(opts?: { start?: number; end?: number }): NodeJS.ReadableStream;
  }

  export interface Torrent extends EventEmitter {
    infoHash: string;
    pieceLength: number;
    pieces: Uint8Array[];
    files: TorrentFile[];
    length: number;
    downloaded: number;
    downloadSpeed: number;
    uploadSpeed: number;
    numPeers: number;
    progress: number;
    done: boolean;
    pause(): void;
    resume(): void;
    select(piece: number, priority?: number): void;
    deselect(piece: number): void;
    on(event: string, listener: (...args: any[]) => void): this;
    once(event: string, listener: (...args: any[]) => void): this;
  }

  export interface WebTorrentOptions {
    maxConns?: number;
    tracker?: { rtcConfig?: RTCConfiguration };
  }

  class WebTorrent extends EventEmitter {
    maxConns: number;
    add(magnet: string, opts: { path: string }, cb: (torrent: Torrent) => void): void;
    add(magnet: string, opts: { path: string }): void;
    remove(infoHash: string, opts: { destroyStore?: boolean }, cb: () => void): Promise<void>;
    get(infoHash: string): Promise<Torrent | null>;
    destroy(cb: () => void): void;
    on(event: string, listener: (...args: any[]) => void): this;
    once(event: string, listener: (...args: any[]) => void): this;
    constructor(opts: WebTorrentOptions);
  }

  export default WebTorrent;
}