# HyperNode Music Player

An offline desktop music player built for a **Data Structures & Algorithms** semester project.
Every library, playlist, queue, history and undo operation runs on **hand-written C++ data
structures** (no STL containers). A React + Electron front-end draws the UI, and an
**Under the Hood** screen shows those structures live.

![Listen Now](docs/screenshots/listen-now.png)

## 1. Architecture

```
┌──────────────────────── Electron ────────────────────────┐
│  Renderer (React 19 + Tailwind v4, src/)                 │
│    App.jsx ── PlayerContext ── views/ + components/      │
│    Web Audio: <audio> → 6-band EQ → preamp → analyser    │
│                │ window.hypernode (preload.js)           │
│  Main process (main.js)                                  │
│    folder scan · music-metadata tags · cover cache       │
│    autosave · tray · mini player · lyrics files          │
│                │ stdin / stdout, one JSON line per cmd   │
│  dsa_engine.exe (dsa_engine.cpp, C++14)                  │
│    SLL · hash table · DLL · list of lists · CLL · queue  │
│    stacks · BST · max-heap · merge sort · Fisher–Yates   │
└──────────────────────────────────────────────────────────┘
```

* **Commands** are pipe-separated (`ADD_PL|TRK-004`, `SORT_LIB|artist|asc`). Every reply carries the
  full state, a `dsaTrace` (structure, operation, Big-O), hash-table stats and allocation counters.
* **Persistence**: after each state-changing command, main.js saves (debounced) through
  `SAVE|<userData>/library.hnl`. The engine writes a tab-escaped text file atomically
  (`.tmp` then rename) and restores it on start with `LOAD`.
* **Import**: folders are scanned recursively. Duplicates (same file) are skipped. Title, artist,
  album, duration and embedded cover art are read from tags, and covers are cached as JPEGs.
  IDs continue from the highest existing `TRK-###`, so they never collide.

## 2. Data structures

| Feature | Structure | Key operations |
|---|---|---|
| Master library | Singly linked list (head + tail) | append O(1), delete O(N) |
| ID lookup / duplicate check | Hash table, djb2 + separate chaining, rehash at load > 0.75 | find / insert O(1) avg |
| Playlist | Doubly linked list with `current` pointer | next / prev O(1), insert / move O(N) |
| Multiple playlists | Singly linked list of DLLs ("list of lists") | switch O(P) |
| Repeat All | Circular linked list (`tail->next == head`) | next O(1), wraps forever |
| Up Next | Linked queue (FIFO) | enqueue / dequeue O(1) |
| Recently Played | Linked stack (LIFO) | push / pop O(1) |
| Undo / Redo | Two linked stacks; delete remembers position + memberships | O(1) push/pop, O(N) restore |
| Sort library | Merge sort on the SLL (split slow/fast, relink) | O(N log N), stable, O(log N) stack |
| Shuffle | Fisher–Yates over a node-pointer array | O(N) |
| Artists / Albums | Binary search tree keyed by name, in-order = alphabetical | O(log N) avg insert, O(N) traversal |
| Top Songs | Array-backed binary max-heap on play count | heapify O(N), extract-max O(log N) |
| Synced lyrics | Binary search over timestamped lines (renderer) | O(log L) per tick |

**Memory safety.** Every node type counts its own constructions and destructions. After
`RESET_ALL` the engine is back to exactly 1 live node (the default playlist) and 1 live array
(the hash buckets). The test suite checks this after ~570 allocations.

![Under the Hood](docs/screenshots/under-the-hood.png)

| Hash table | BST grouping | Max-heap |
|---|---|---|
| ![](docs/screenshots/hash-table.png) | ![](docs/screenshots/bst.png) | ![](docs/screenshots/heap.png) |

## 3. Player features

* Apple Music style UI with dark and light themes, artwork and auto-generated gradient covers
* Listen Now, Top Songs, Songs (sortable columns), Artists, Albums, Recently Played, playlists, Repeat Loop
* Drag-and-drop playlist reordering, shuffle, create / rename / delete playlists
* 6-band equalizer with presets and preamp, live spectrum visualizer
* Folder import with tags and cover art, plus **Manage Folders** to remove a whole folder (with undo)
* Three royalty-free demo tracks via **Load Demo Tracks**
* Synced `.lrc` lyrics (or plain `.txt`) placed next to the audio file, click a line to seek
* Media keys and OS media overlay (Media Session), tray menu, always-on-top mini player
* Shortcuts: `Space` play/pause · `Ctrl+F` search · `Ctrl+←/→` previous/next · `Ctrl+Z` / `Ctrl+Y` undo/redo

| Songs | Manage Folders | Light mode |
|---|---|---|
| ![](docs/screenshots/songs.png) | ![](docs/screenshots/manage-folders.png) | ![](docs/screenshots/light-mode.png) |

![Mini player](docs/screenshots/mini-player.png)

## 4. Project layout

```
demo_tracks/        Royalty-free demo songs (bundled into the .exe)
dsa_engine.cpp      C++ engine (all data structures + command loop)
test_engine.js      End-to-end engine tests (15 sections + leak check)
main.js / preload.js  Electron main process and the safe bridge
src/App.jsx         State, playback logic, PlayerContext
src/views/          ListenNow, Songs, Browse (artists/albums/top), Collections, DsaLab
src/components/     Sidebar, PlayerBar, SidePanel, TrackTable, EqualizerPanel, MiniPlayer, …
src/lib/            audio-graph (Web Audio EQ), lrc parser, formatting helpers
```

## 5. Build and run

Requirements: Node.js 18+ and MinGW g++ (C++14).

```bash
npm install
npm run build:cpp   # compile dsa_engine.exe
npm run test:cpp    # run the engine test suite
npm start           # build the UI and launch Electron
npm run dist        # optional: portable Windows .exe in release/
```

User data (library file and cover cache) lives in Electron's `userData` folder. It opens from
**Under the Hood → Memory & Trace → Open data folder**.

## 6. Demo music credits

The songs in `demo_tracks/` are royalty-free music from [Pixabay](https://pixabay.com/music/),
used under the [Pixabay Content License](https://pixabay.com/service/license-summary/).

| Track | Artist | Pixabay ID |
|---|---|---|
| The Epic Dramatic Movie Score (Short) | alex_besss | 636358 |
| Epic Hollywood | audiodollar | 612183 |
| Trailer Hollywood | the_mountain | 576590 |
