// Map a byte offset within a torrent file to the piece index containing it.
// WebTorrent's Torrent.pieceLength is the piece size in bytes.

export function byteOffsetToPieceIndex(byteOffset: number, pieceLength: number): number {
  if (pieceLength <= 0) {
    throw new Error('pieceLength must be > 0');
  }
  if (byteOffset < 0) {
    throw new Error('byteOffset must be >= 0');
  }
  return Math.floor(byteOffset / pieceLength);
}

// Generate a contiguous piece window starting at playheadPiece.
// Window size = how many pieces the engine will priority-boost.
export function pieceWindow(
  playheadPiece: number,
  totalPieces: number,
  windowSize: number,
): number[] {
  if (windowSize <= 0) return [];
  const start = Math.max(0, playheadPiece);
  const end = Math.min(totalPieces, start + windowSize);
  const out: number[] = [];
  for (let i = start; i < end; i++) out.push(i);
  return out;
}

// Compute the difference between two windows, for selecting/deselecting.
export function diffWindows(
  next: number[],
  prev: number[],
): { toSelect: number[]; toDeselect: number[] } {
  const nextSet = new Set(next);
  const prevSet = new Set(prev);
  const toSelect = next.filter((i) => !prevSet.has(i));
  const toDeselect = prev.filter((i) => !nextSet.has(i));
  return { toSelect, toDeselect };
}