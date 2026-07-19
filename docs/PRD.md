# Product Requirement Document (PRD)
## Project: TorrenStream Desktop

**Author:** Arya Dhira  
**Status:** Draft / Technical Specifications Proposal  
**Target Stack:** Electron, WebTorrent Hybrid, Vite, SQLite  
**Date:** July 18, 2026  

---

## 1. Executive Summary & Objective

The objective of this project is to build a high-performance, cross-platform desktop application that enables users to browse, instantly stream, and simultaneously download high-quality movie torrents sourced from the YTS network. Traditional web environments fail this operational standard due to web browser networking limitations restricting connections to native TCP/UDP BitTorrent swarms.

By leveraging **Electron** alongside a native-capable BitTorrent engine (**WebTorrent Hybrid**), the app bypasses these sandbox restrictions. It ensures that media buffer components prioritize sequential data streaming for instant playback, while running a resilient down-stream worker thread in the background to persist the absolute block asset permanently onto local disk storage.

---

## 2. System Architecture & Flow

The core desktop application follows a decoupled multi-process architecture native to Electron:
* **Main Process (Node.js Engine):** Coordinates the application lifecycle, manages low-level native TCP/UDP sockets via WebTorrent, reads/writes file blocks sequentially, runs an internal HTTP streaming media micro-server, and interacts directly with a local SQLite transactional engine.
* **Renderer Process (Vite Front-end Window):** Renders a fluid, hardware-accelerated presentation framework utilizing a semantic HTML5 video player layout (Plyr/Video.js), displays progress tickers, and queries the remote YTS API gateway safely.

> 💡 **Core Streaming Engine Mechanism:** Unlike standard torrenting which downloads random rarest-first blocks, the application instructs the backend engine to perform **sequential piece prioritization** for chunks associated with the current playhead position, while leaving standard swarm pieces to populate the rest of the disk allocation concurrently.

---

## 3. Functional Requirements

### 3.1 Catalog Navigation & Metadata Synchronization
* The system must natively pull data grids from the official YTS API (e.g., `/api/v2/list_movies.json`) including titles, high-res posters, genres, IMDb ratings, and exact magnet/torrent hash values.
* Users must be capable of sorting metadata parameters via clear UI tags (Trending, Downloads, Top Peer Count, Year).
* The interface must support clean fuzzy string matching for active real-time filtering of titles locally and remotely.

### 3.2 Instant Media Playback Pipeline
* When a user triggers a movie stream, the Main process must spin up an unexposed local HTTP instance binding dynamically to an open high-range port (e.g., `http://localhost:8888/stream/:infoHash`).
* The server must natively respect and respond to HTTP `Range` headers sent by the video player, allowing the playhead to aggressively jump forward or backward through the timeline.
* Supported target wrappers include HTML5 audio/video frameworks optimized to support standard YTS codecs out of the box (H.264/AAC inside `.mp4` containers and `.mkv` extensions).

### 3.3 Background Downloader & Storage Allocation
* Upon initiating playback, the system must trigger a structural file pre-allocation step inside a user-defined download directory.
* Closing the player window or minimizing the primary screen must not kill the active daemon worker; the download task will scale background operations up to max download threshold capacity unless explicitly paused.
* Visual download speeds (MB/s), peer connected statistics, ETA counts, and fractional percentage calculations must maintain active IPC channel pipelines to update front-end progress views smoothly.

### 3.4 Persistent State & Resumability Matrix
* **Download State:** The app must continuously track block integrity via SQLite. If the app closes abruptly, it must execute hash-verification on boot and resume missing piece matching without data duplication.
* **Playback Progress State:** A background throttle thread must store the media playback progress (in absolute seconds) to local storage every 5 seconds. On media restart, the app must auto-seek to the stored interval.

---

## 4. Technical & Non-Functional Specifications

| Requirement Area | Technical Specification Parameter |
| :--- | :--- |
| **Application Shell** | Electron v31+ runtime container wrapper containing isolated secure rendering paths. |
| **Networking Tier** | `webtorrent-hybrid` module utilizing Node.js native bindings to interface with standard TCP/UDP and WebRTC trackers simultaneously. |
| **State Engine** | SQLite3 (via `better-sqlite3` native extension) for fast query speeds and persistent state storage. |
| **Target Platforms** | Windows 10/11 x64, macOS (Intel & Apple Silicon), Ubuntu Linux LTS x64 builds. |
| **Seeking Latency** | Piece reconfiguration must drop player buffering stall durations beneath 3.5 seconds during a sequential playhead jump command. |

---

## 5. Core Data Model & Schema

The system utilizes a structured relational SQLite architecture to handle states flawlessly. The two primary tracking schemas required are structured below:

### Table: `downloads`

| Column Name | Data Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `info_hash` | TEXT | PRIMARY KEY | Unique torrent Identifier string. |
| `title` | TEXT | NOT NULL | Movie title string parsed from YTS. |
| `save_path` | TEXT | NOT NULL | Absolute target folder location on host disk. |
| `status` | TEXT | DEFAULT 'downloading' | State: `downloading`, `paused`, `completed`. |

### Table: `playback_history`

| Column Name | Data Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `info_hash` | TEXT | PRIMARY KEY | Foreign Key pointing to tracked item record. |
| `last_position_seconds` | REAL | DEFAULT 0.0 | Floating point location of user video playhead. |
| `total_duration_seconds` | REAL | DEFAULT 0.0 | Full length calculation of video track asset. |
| `updated_at` | INTEGER | NOT NULL | Unix epoch format tracking date markers. |

---

## 6. User Flow Matrix

1. **Discovery:** User opens the app interface, views the home gallery populated via cached or live YTS endpoints, and selects a title card.
2. **Initialization:** Clicking "Stream Now" kicks off an asynchronous pipeline: the main thread downloads the `.torrent` metadata structure, maps file paths, creates structural local storage frames, and boots the micro HTTP daemon.
3. **Playback & Buffering:** The video component triggers the stream URL. The engine focuses exclusively on pulling pieces 0 through 5 to kick off instant video parsing. The remaining swarm blocks are concurrently pulled via standard priority matrices.
4. **Interruption Handling:** The user updates or closes the application window. The system catches the SIGINT interrupt signal, gracefully closes active tracker connections, syncs the current frame location timeline markers to SQLite, and flushes cache pools safely to hard disk boundaries.