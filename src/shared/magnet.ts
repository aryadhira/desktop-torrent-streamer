// Public magnet URIs built from a bare info hash (as returned by YTS/Pirate
// Bay) have no announce trackers, leaving peer discovery entirely to DHT.
// Some networks block/throttle DHT's UDP traffic, so torrent adds can hang
// indefinitely. Appending a set of well-known public trackers gives WebTorrent
// a much faster, more reliable path to peers.
const DEFAULT_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://tracker.openbittorrent.com:6969/announce',
  'udp://open.stealth.si:80/announce',
  'udp://exodus.desync.com:6969/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://explodie.org:6969/announce',
  'udp://tracker-udp.gbitt.info:80/announce',
  'udp://open.demonii.com:1337/announce',
];

export function buildMagnetUri(infoHash: string, name: string): string {
  const params = new URLSearchParams();
  params.set('dn', name);
  let uri = `magnet:?xt=urn:btih:${infoHash}&${params.toString()}`;
  for (const tr of DEFAULT_TRACKERS) {
    uri += `&tr=${encodeURIComponent(tr)}`;
  }
  return uri;
}
