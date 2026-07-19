# TorrentStream Desktop

A high-performance, cross-platform desktop application for streaming and downloading movie torrents from the YTS network with automatic fallback support.

## Features

- **Seamless Movie Streaming**: Instantly stream movies while downloading in the background
- **Automatic Fallback Sources**: If YTS.mx is unavailable, automatically falls back to public torrent search APIs (The Pirate Bay) and cached data
- **YTS Integration**: Browse, search, and filter movies from the YTS catalog
- **Background Downloading**: Continue downloads even when the player window is closed
- **Sequential Piece Prioritization**: Optimized for instant playback with <3.5s seek latency
- **Persistent State**: SQLite-backed download/resume state and playback position tracking
- **Tray Application**: Run as a background daemon with system tray controls
- **Cross-Platform**: Windows, macOS, and Linux support
- **Responsive UI**: Built with React, Vite, and Tailwind-inspired styling

## Architecture

### Primary Components
- **Main Process (Node.js/Electron)**: 
  - WebTorrent Hybrid torrent client with sequential piece selection
  - BetterSQLite3 database for persistent state
  - HTTP Range server for streaming to HTML5 video
  - Automatic torrent source management with failover

- **Renderer Process (React/Vite)**:
  - Movie browsing, search, and details
  - Video player with progress tracking
  - Downloads management and settings
  - IPC communication with main process

### Fallback System
When the primary YTS.mx API is unreachable, the application automatically tries:
1. **The Pirate Bay API** - Search torrents and extract metadata from filenames
2. **Cached Data** - Serve previously downloaded movies from local SQLite database

## Installation

### Prerequisites
- Node.js >= 18.0.0
- npm >= 9.0.0

### Development Setup
```bash
# Clone the repository
git clone <repository-url>
cd torrent-streamer

# Install dependencies
npm install

# Rebuild native modules for Electron (if needed)
npm run postinstall
```

## Usage

### Development Mode (with Hot Module Replacement)
```bash
# Disable sandbox for development in headless environments
ELECTRON_DISABLE_SANDBOX=1 npm run dev
```
The application will be available at:
- Electron app: launched automatically
- Vite dev server: http://localhost:5173/

### Production Build
```bash
# Build the application
npm run build

# Start the built application
npm start
```

### Platform-Specific Packaging
```bash
# Create platform-specific distributables
npm run package:win   # Windows (NSIS + portable)
npm run package:mac   # macOS (DMG)
npm run package:linux # Linux (AppImage + deb)
```

## Configuration

### Settings
Access via the Settings page in the application:
- **Download Directory**: Where torrent files are saved
- **Network Limits**: Max download/upload speeds (0 = unlimited)
- **Max Peers**: Maximum number of torrent connections
- **Theme**: System, Dark, or Light appearance

### Environment Variables
- `ELECTRON_DISABLE_SANDBOX=1`: Required for development in some Linux environments
- `ELECTRON_ENABLE_LOGGING=1`: Enable Chromium logging
- `ELECTRON_ENABLE_STACK_DUMPING=1`: Enable stack dumps on crashes

## Troubleshooting

### Common Issues

#### 1. "Failed to load image from path '/resources/tray-icon.png'"
- Ensure the tray icon exists at `resources/tray-icon.png`
- Run `npm run postinstall` to regenerate if missing

#### 2. better-sqlite3 Node.js version mismatch
- Error: `was compiled against a different Node.js version`
- Solution: Run `npm run postinstall` to rebuild against Electron's Node.js version

#### 3. Application fails to start due to GPU errors
- Errors like `GPU process launch failed: error_code=1002` are normal in headless environments
- The application will still function correctly; these are Chromium GPU process errors
- For headless operation, ensure `ELECTRON_DISABLE_SANDBOX=1` is set

#### 4. No movies load / blank pages
- Check DevTools console for IPC errors
- Verify the preload script is loading: check for `[SourceManager] Initialized` in main process logs
- Try manual failover test: disconnect network and restart - should fall back to Pirate Bay

### Logs
- Main process logs appear in the terminal where you started the application
- Enable more verbose logging with:
  ```bash
  ELECTRON_ENABLE_LOGGING=1 ELECTRON_ENABLE_STACK_DUMPING=1 npm run dev
  ```

## Development

### Code Structure
```
src/
├── main/                 # Main process (Electron)
│   ├── ipc/              # IPC handlers and channels
│   ├── services/         # Business logic (YTS, torrent sources, etc.)
│   ├── torrent/          # WebTorrent engine and streaming
│   └── db/               # Database layer and repositories
├── preload/              # Preload script (contextBridge)
├── renderer/             # Renderer process (React/Vite)
│   ├── api/              # TanStack Query hooks over window.api
│   ├── components/       # Reusable UI components
│   ├── routes/           # Page components
│   ├── store/            # Zustand stores
│   └── styles.css        # Global styles
└── shared/               # TypeScript interfaces shared between processes
```

### Available Scripts
- `npm run dev`: Start development mode
- `npm run build`: Build for production
- `npm start`: Run built application
- `npm run package`: Create platform distributables
- `npm run lint`: Run ESLint
- `npm run format`: Format code with Prettier
- `npm run typecheck`: Run TypeScript compiler
- `npm run test`: Run Vitest tests
- `npm run test:watch`: Run Vitest in watch mode

## Fallback System Details

### Source Priority
1. **YTS.mx API** (priority 0) - Primary source with rich metadata
2. **Torrent Search** (priority 10) - The Pirate Bay API with metadata extraction
3. **Cached Data** (priority 100) - Local SQLite database of previous downloads

### Failover Logic
- Each source gets 8 seconds to respond before timing out
- Maximum of 2 fallback attempts (YTS → Pirate Bay → Cache)
- Health monitoring tracks success/failure rates per source
- Automatic recovery when primary source becomes available again

### Metadata Extraction (Fallback Sources)
When using fallback sources that lack rich metadata:
- Title parsing: Extract clean title from torrent filename
- Year detection: Regex patterns for 4-digit years (1900-2099)
- Quality detection: Identify 720p/1080p/2160p from filename
- Type detection: Identify BluRay, WEB-DL, etc. from filename
- Magnet link construction: `magnet:?xt=urn:btih:<info_hash>&dn=<filename>`

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- [WebTorrent Hybrid](https://github.com/feross/webtorrent-hybrid) - Torrent client
- [Electron Vite](https://github.com/Simonwep/electron-vite) - Build tool
- [YTS.am](https://yts.am) - Primary movie torrent source
- [The Pirate Bay API](https://apibay.org) - Fallback torrent search source
- [BetterSQLite3](https://github.com/JoshuaWise/better-sqlite3) - Embedded SQL database