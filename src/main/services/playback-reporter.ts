// Throttled playback position reporter. Persists every 5s per info_hash.

import { playbackRepo } from '../db/repositories/playback.repo.js';
import { getDb } from '../db/database.js';

const THROTTLE_MS = 5000;
const pending = new Map<string, { lastPosition: number; totalDuration: number; timer: NodeJS.Timeout | null }>();

export function reportProgress(
  infoHash: string,
  lastPosition: number,
  totalDuration: number,
): void {
  let entry = pending.get(infoHash);
  if (!entry) {
    entry = { lastPosition, totalDuration, timer: null };
    pending.set(infoHash, entry);
  } else {
    entry.lastPosition = lastPosition;
    entry.totalDuration = totalDuration;
  }
  if (entry.timer) return;
  entry.timer = setTimeout(() => {
    flush(infoHash);
  }, THROTTLE_MS);
}

export function flush(infoHash: string): void {
  const entry = pending.get(infoHash);
  if (!entry) return;
  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }
  playbackRepo.upsert(getDb(), infoHash, entry.lastPosition, entry.totalDuration);
  pending.delete(infoHash);
}

export function flushAll(): void {
  for (const infoHash of Array.from(pending.keys())) flush(infoHash);
}