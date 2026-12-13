const { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage, shell } = require('electron');
const { spawn } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { pathToFileURL, fileURLToPath } = require('url');

let mainWindow = null;
let tray = null;
let engineProc = null;
let stdoutBuffer = '';
const pendingQueue = [];

let isMini = false;
let normalBounds = null;
let playerState = { title: '', artist: '', isPlaying: false };

const SUPPORTED_EXTS = new Set(['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.opus', '.webm']);
const MAX_SCAN_DEPTH = 4;

// Commands that only read state: everything else triggers an autosave
const READ_ONLY = new Set(['GET_STATE', 'MEM_STATS', 'SEARCH_LIB', 'FIND_ID', 'HASH_INFO', 'GROUP_BY', 'TOP_PLAYED', 'SAVE', 'LOAD']);

const dataDir = () => app.getPath('userData');
const libraryFile = () => path.join(dataDir(), 'library.hnl');
const coversDir = () => path.join(dataDir(), 'covers');
const coverIndexFile = () => path.join(coversDir(), 'index.json');

/* ───────────────────────── C++ engine bridge ───────────────────────── */

function getEnginePath() {
  return app.isPackaged ? path.join(process.resourcesPath, 'dsa_engine.exe') : path.join(__dirname, 'dsa_engine.exe');
}

function startCppEngine() {
  const exePath = getEnginePath();
  if (!fs.existsSync(exePath)) throw new Error(`C++ engine binary not found at: ${exePath}`);

  engineProc = spawn(exePath, [], { cwd: path.dirname(exePath), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });

  engineProc.stdout.on('data', (chunk) => {
    stdoutBuffer += chunk.toString('utf8');
    let newlineIdx;
    while ((newlineIdx = stdoutBuffer.indexOf('\n')) !== -1) {
      const line = stdoutBuffer.slice(0, newlineIdx).trim();
      stdoutBuffer = stdoutBuffer.slice(newlineIdx + 1);
      if (!line || pendingQueue.length === 0) continue;
      const { resolve, reject, timer } = pendingQueue.shift();
      clearTimeout(timer);
      try {
        resolve(JSON.parse(line));
      } catch (err) {
        reject(new Error(`Invalid JSON from C++ engine: ${err.message}`));
      }
    }
  });

  engineProc.stderr.on('data', (data) => console.error('[C++ Engine stderr]:', data.toString()));

  engineProc.on('close', (code) => {
    while (pendingQueue.length > 0) {
      const { reject, timer } = pendingQueue.shift();
      clearTimeout(timer);
      reject(new Error(`C++ engine exited unexpectedly (code ${code})`));
    }
    engineProc = null;
  });
}

function sendEngineCommand(cmdLine) {
  return new Promise((resolve, reject) => {
    if (!engineProc || !engineProc.stdin.writable) {
      try {
        startCppEngine();
      } catch (err) {
        return reject(err);
      }
    }
    const sanitized = String(cmdLine).replace(/[\r\n]+/g, ' ').trim();
    const timer = setTimeout(() => reject(new Error(`C++ engine command timed out: ${sanitized.split('|')[0]}`)), 15000);
    pendingQueue.push({ resolve, reject, timer });
    engineProc.stdin.write(sanitized + '\n');
  });
}

/* ───────────────────────── Persistence (autosave) ───────────────────────── */

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 600);
}

async function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    fs.mkdirSync(dataDir(), { recursive: true });
    await sendEngineCommand(`SAVE|${libraryFile()}`);
  } catch (err) {
    console.error('Autosave failed:', err.message);
  }
}

async function runCommand(cmdLine) {
  const res = await sendEngineCommand(cmdLine);
  const cmd = String(cmdLine).split('|')[0].trim();
  if (res && res.ok && !READ_ONLY.has(cmd)) scheduleSave();
  return res;
}

/* ───────────────────────── Covers (cached album art) ───────────────────────── */

let coverIndex = {};
function loadCoverIndex() {
  try {
    coverIndex = JSON.parse(fs.readFileSync(coverIndexFile(), 'utf8'));
  } catch (_) {
    coverIndex = {};
  }
}
function saveCoverIndex() {
  try {
    fs.mkdirSync(coversDir(), { recursive: true });
    fs.writeFileSync(coverIndexFile(), JSON.stringify(coverIndex));
  } catch (err) {
    console.error('Could not write cover index:', err.message);
  }
}

function storeCover(fileUrl, picture) {
  if (!picture || !picture.data) return;
  const ext = /png/i.test(picture.format || '') ? '.png' : '.jpg';
  const name = crypto.createHash('sha1').update(fileUrl).digest('hex').slice(0, 20) + ext;
  const target = path.join(coversDir(), name);
  fs.mkdirSync(coversDir(), { recursive: true });
  fs.writeFileSync(target, Buffer.from(picture.data));
  coverIndex[fileUrl] = pathToFileURL(target).href;
}

/* ───────────────────────── Folder scanning ───────────────────────── */

function sanitizeField(val) {
  return String(val ?? '').replace(/[|\r\n]+/g, ' ').trim();
}

function formatDuration(secs) {
  if (!Number.isFinite(secs) || secs <= 0) return '0:00';
  const total = Math.round(secs);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function parseTrackMetadataFromFilename(fileName) {
  const base = path.basename(fileName, path.extname(fileName)).replace(/^\d{1,3}[\s.\-_]+/, '');
  const parts = base.split(' - ');
  if (parts.length >= 2) {
    return { artist: parts[0].trim() || 'Unknown Artist', title: parts.slice(1).join(' - ').trim() || base };
  }
  return { artist: 'Unknown Artist', title: base.replace(/[_]+/g, ' ').trim() };
}

function collectAudioFiles(dir, depth = 0, out = []) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (_) {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && depth < MAX_SCAN_DEPTH && !e.name.startsWith('.')) {
      collectAudioFiles(full, depth + 1, out);
    } else if (e.isFile() && SUPPORTED_EXTS.has(path.extname(e.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

let mmModule = null;
async function readTags(fullPath) {
  try {
    if (!mmModule) mmModule = await import('music-metadata');
    const meta = await mmModule.parseFile(fullPath, { duration: true, skipCovers: false });
    return meta;
  } catch (_) {
    return null;
  }
}

// Next free id: highest existing TRK-### + 1 (never collides after deletes)
function nextIdNumber(library) {
  let max = 0;
  for (const s of library || []) {
    const m = /^TRK-(\d+)$/.exec(s.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

async function scanFolderIntoLibrary(folderPath, onProgress, defaultAlbum) {
  const audioFiles = collectAudioFiles(folderPath).sort((a, b) => a.localeCompare(b));
  const state = await sendEngineCommand('GET_STATE');
  const known = new Set((state.library || []).map((s) => (s.filePath || '').toLowerCase()));
  let nextNum = nextIdNumber(state.library);

  let added = 0;
  let duplicates = 0;
  let failed = 0;
  let coversChanged = false;

  for (let i = 0; i < audioFiles.length; i++) {
    const fullPath = audioFiles[i];
    const fileUrl = pathToFileURL(fullPath).href;
    if (onProgress) onProgress({ done: i, total: audioFiles.length, file: path.basename(fullPath) });

    if (known.has(fileUrl.toLowerCase())) {
      duplicates++;
      continue;
    }

    const fromName = parseTrackMetadataFromFilename(fullPath);
    const tags = await readTags(fullPath);
    const common = tags?.common || {};
    const title = common.title || fromName.title;
    const artist = common.artist || common.albumartist || fromName.artist;
    const album = common.album || defaultAlbum || path.basename(path.dirname(fullPath));
    const duration = formatDuration(tags?.format?.duration);

    if (common.picture && common.picture.length > 0) {
      try {
        storeCover(fileUrl, common.picture[0]);
        coversChanged = true;
      } catch (_) {
        /* cover is optional */
      }
    }

    const id = `TRK-${String(nextNum).padStart(3, '0')}`;
    const cmd = ['ADD_LIB_Q', id, title, artist, album, duration, fileUrl].map(sanitizeField).join('|');
    const res = await sendEngineCommand(cmd);
    if (res.ok) {
      added++;
      nextNum++;
      known.add(fileUrl.toLowerCase());
    } else {
      failed++;
    }
  }

  if (coversChanged) saveCoverIndex();
  if (added > 0) scheduleSave();
  const finalState = await sendEngineCommand('GET_STATE');
  return { folderPath, totalFound: audioFiles.length, added, duplicates, failed, state: finalState };
}

/* ───────────────────────── Music folders (group / remove) ───────────────────────── */

function songDir(filePath) {
  try {
    if (!filePath || !filePath.startsWith('file:')) return null;
    return path.dirname(fileURLToPath(filePath));
  } catch (_) {
    return null;
  }
}

// Parent folder of every song, with sub-folders folded into the highest folder that also holds songs
function groupLibraryByFolder(library) {
  const dirs = new Map(); // lowercased dir -> display dir
  for (const s of library || []) {
    const d = songDir(s.filePath);
    if (d) dirs.set(d.toLowerCase(), d);
  }
  const keys = [...dirs.keys()].sort((a, b) => a.length - b.length);
  const rootOf = new Map();
  for (const k of keys) {
    const parent = keys.find((r) => r !== k && k.startsWith(r.endsWith(path.sep) ? r : r + path.sep));
    rootOf.set(k, parent ? rootOf.get(parent) : k);
  }
  const folders = new Map();
  for (const s of library || []) {
    const d = songDir(s.filePath);
    if (!d) continue;
    const root = rootOf.get(d.toLowerCase());
    if (!folders.has(root)) folders.set(root, { path: dirs.get(root), ids: [], exists: fs.existsSync(dirs.get(root)) });
    folders.get(root).ids.push(s.id);
  }
  return [...folders.values()].map((f) => ({ path: f.path, name: path.basename(f.path) || f.path, count: f.ids.length, exists: f.exists, ids: f.ids }));
}

async function listMusicFolders() {
  const state = await sendEngineCommand('GET_STATE');
  const library = state.library || [];
  const folders = groupLibraryByFolder(library).sort((a, b) => a.name.localeCompare(b.name));
  const withoutFile = library.filter((s) => !songDir(s.filePath)).length;
  return { folders: folders.map(({ ids, ...f }) => f), withoutFile };
}

// Each song goes through DEL_LIB, so it also leaves playlists, the loop and the queue,
// and lands on the Undo Stack: undoing `removed` times brings the whole folder back.
async function removeMusicFolder(folderPath) {
  const state = await sendEngineCommand('GET_STATE');
  const folder = groupLibraryByFolder(state.library).find((f) => f.path.toLowerCase() === String(folderPath).toLowerCase());
  if (!folder) return { removed: 0, failed: 0, state };
  let removed = 0;
  let failed = 0;
  for (const id of folder.ids) {
    const res = await sendEngineCommand(`DEL_LIB|${sanitizeField(id)}`);
    if (res.ok) removed++;
    else failed++;
  }
  if (removed > 0) scheduleSave();
  return { removed, failed, state: await sendEngineCommand('GET_STATE') };
}

async function undoTimes(times) {
  let restored = 0;
  for (let i = 0; i < times; i++) {
    const res = await sendEngineCommand('UNDO');
    if (!res.ok) break;
    restored++;
  }
  if (restored > 0) scheduleSave();
  return { restored, state: await sendEngineCommand('GET_STATE') };
}

/* ───────────────────────── Demo tracks ───────────────────────── */

// Real demo songs live in demo_tracks/ (project folder in dev, resources/ when packaged)
function bundledDemoDir() {
  return app.isPackaged ? path.join(process.resourcesPath, 'demo_tracks') : path.join(__dirname, 'demo_tracks');
}

function sampleTracksDir() {
  return path.join(app.isPackaged ? dataDir() : __dirname, 'sample_tracks');
}

function ensureSampleTracks() {
  const sampleDir = sampleTracksDir();
  fs.mkdirSync(sampleDir, { recursive: true });

  let bundled = [];
  try {
    bundled = fs.readdirSync(bundledDemoDir()).filter((f) => SUPPORTED_EXTS.has(path.extname(f).toLowerCase()) || f.toLowerCase().endsWith('.lrc'));
  } catch (_) {
    /* no bundled demos: fall back to generated tones below */
  }

  if (bundled.some((f) => SUPPORTED_EXTS.has(path.extname(f).toLowerCase()))) {
    // sample_tracks/ is app-managed: keep it an exact copy of the bundled demo set
    const keep = new Set(bundled.map((f) => f.toLowerCase()));
    for (const f of fs.readdirSync(sampleDir)) {
      const isDemoFile = SUPPORTED_EXTS.has(path.extname(f).toLowerCase()) || f.toLowerCase().endsWith('.lrc');
      if (isDemoFile && !keep.has(f.toLowerCase())) {
        try {
          fs.rmSync(path.join(sampleDir, f), { force: true });
        } catch (_) {
          /* ignore */
        }
      }
    }
    for (const f of bundled) {
      const dest = path.join(sampleDir, f);
      if (!fs.existsSync(dest)) fs.copyFileSync(path.join(bundledDemoDir(), f), dest);
    }
    return sampleDir;
  }

  const existing = fs.readdirSync(sampleDir).filter((f) => SUPPORTED_EXTS.has(path.extname(f).toLowerCase()));
  if (existing.length > 0) return sampleDir;
  generateToneDemos(sampleDir);
  return sampleDir;
}

// Library entries for demo songs that are no longer shipped (file gone from sample_tracks/)
async function removeLegacyDemosFromLibrary() {
  const sampleDir = sampleTracksDir().toLowerCase();
  const state = await sendEngineCommand('GET_STATE');
  let removed = 0;
  for (const s of state.library || []) {
    const dir = songDir(s.filePath);
    if (dir && dir.toLowerCase() === sampleDir && !fs.existsSync(fileURLToPath(s.filePath))) {
      const res = await sendEngineCommand(`DEL_LIB|${s.id}`);
      if (res.ok) removed++;
    }
  }
  if (removed > 0) scheduleSave();
  return removed;
}

// Fallback when no real demo songs are bundled: short synthetic tones
function generateToneDemos(sampleDir) {
  const demos = [
    { file: 'Neon Pulse - Midnight Synth.wav', freq: 261.63, secs: 4 },
    { file: 'Aether - Solar Drift.wav', freq: 329.63, secs: 4 },
    { file: 'Kairo - Binary Rain.wav', freq: 392.0, secs: 4 },
    { file: 'Nova - Pointer Waltz.wav', freq: 440.0, secs: 4 }
  ];
  const sampleRate = 22050;
  for (const d of demos) {
    const numSamples = sampleRate * d.secs;
    const dataSize = numSamples * 2;
    const buf = Buffer.alloc(44 + dataSize);
    buf.write('RIFF', 0);
    buf.writeUInt32LE(36 + dataSize, 4);
    buf.write('WAVE', 8);
    buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(sampleRate * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write('data', 36);
    buf.writeUInt32LE(dataSize, 40);
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t * 4) * Math.min(1, (d.secs - t) * 4);
      const wave = 0.55 * Math.sin(2 * Math.PI * d.freq * t) + 0.25 * Math.sin(2 * Math.PI * d.freq * 1.5 * t);
      buf.writeInt16LE(Math.floor(Math.max(-1, Math.min(1, wave * env * 0.4)) * 32767), 44 + i * 2);
    }
    fs.writeFileSync(path.join(sampleDir, d.file), buf);
  }
  return sampleDir;
}

/* ───────────────────────── Lyrics (.lrc / .txt next to the audio file) ───────────────────────── */

function readLyrics(fileUrl) {
  try {
    if (!fileUrl || !fileUrl.startsWith('file:')) return null;
    const audioPath = fileURLToPath(fileUrl);
    const base = audioPath.slice(0, audioPath.length - path.extname(audioPath).length);
    for (const ext of ['.lrc', '.LRC', '.txt']) {
      const candidate = base + ext;
      if (fs.existsSync(candidate)) {
        return { text: fs.readFileSync(candidate, 'utf8'), synced: ext.toLowerCase() === '.lrc', path: candidate };
      }
    }
  } catch (_) {
    /* ignore */
  }
  return null;
}

/* ───────────────────────── Window, mini player, tray ───────────────────────── */

function iconPath() {
  return path.join(__dirname, 'build', 'icon.png');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#1c1c1e',
    title: 'HyperNode Music',
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false // allows local file:// audio playback from user-selected folders
    }
  });

  mainWindow.setMenuBarVisibility(false);
  const distIndex = path.join(__dirname, 'dist', 'index.html');
  mainWindow.loadFile(fs.existsSync(distIndex) ? distIndex : path.join(__dirname, 'index.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setMiniMode(on) {
  if (!mainWindow || on === isMini) return isMini;
  isMini = on;
  if (on) {
    normalBounds = mainWindow.getBounds();
    mainWindow.setMinimumSize(340, 150);
    mainWindow.setSize(380, 172);
    mainWindow.setAlwaysOnTop(true, 'floating');
    mainWindow.setResizable(false);
  } else {
    mainWindow.setResizable(true);
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setMinimumSize(1120, 720);
    if (normalBounds) mainWindow.setBounds(normalBounds);
  }
  mainWindow.webContents.send('window:mini-changed', isMini);
  updateTrayMenu();
  return isMini;
}

function sendControl(action) {
  if (mainWindow) mainWindow.webContents.send('player:control', action);
}

function showWindow() {
  if (!mainWindow) createWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function updateTrayMenu() {
  if (!tray) return;
  const nowPlaying = playerState.title ? `${playerState.title} — ${playerState.artist}` : 'Not Playing';
  tray.setToolTip(`HyperNode Music\n${nowPlaying}`.slice(0, 127));
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: nowPlaying.slice(0, 60), enabled: false },
      { type: 'separator' },
      { label: playerState.isPlaying ? 'Pause' : 'Play', click: () => sendControl('toggle') },
      { label: 'Next', click: () => sendControl('next') },
      { label: 'Previous', click: () => sendControl('prev') },
      { type: 'separator' },
      { label: isMini ? 'Exit Mini Player' : 'Mini Player', click: () => setMiniMode(!isMini) },
      { label: 'Show HyperNode', click: showWindow },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
  );
}

function createTray() {
  const img = nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16, quality: 'best' });
  tray = new Tray(img);
  tray.on('click', showWindow);
  updateTrayMenu();
}

/* ───────────────────────── App lifecycle & IPC ───────────────────────── */

app.whenReady().then(async () => {
  app.setAppUserModelId('com.ist.hypernode.musicplayer');
  ensureSampleTracks();
  loadCoverIndex();
  startCppEngine();

  // Restore the last session from disk (silently ignored on first run)
  if (fs.existsSync(libraryFile())) {
    try {
      const res = await sendEngineCommand(`LOAD|${libraryFile()}`);
      if (!res.ok) console.error('Could not load library:', res.message);
      else await removeLegacyDemosFromLibrary();
    } catch (err) {
      console.error('Could not load library:', err.message);
    }
  }

  createWindow();
  createTray();

  ipcMain.handle('dsa:command', (_event, cmdLine) => runCommand(cmdLine));

  ipcMain.handle('fs:scanFolder', async (event) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a music folder',
      properties: ['openDirectory']
    });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    return scanFolderIntoLibrary(result.filePaths[0], (p) => event.sender.send('fs:scanProgress', p));
  });

  ipcMain.handle('fs:loadSamples', async () => {
    const dir = ensureSampleTracks();
    await removeLegacyDemosFromLibrary();
    return scanFolderIntoLibrary(dir, null, 'Demo Tracks');
  });
  ipcMain.handle('fs:listFolders', () => listMusicFolders());
  ipcMain.handle('fs:removeFolder', (_e, folderPath) => removeMusicFolder(folderPath));
  ipcMain.handle('dsa:undoTimes', (_e, times) => undoTimes(Math.max(0, Math.min(10000, Number(times) || 0))));
  ipcMain.handle('fs:covers', () => coverIndex);
  ipcMain.handle('fs:lyrics', (_e, fileUrl) => readLyrics(fileUrl));
  ipcMain.handle('fs:fileExists', (_e, fileUrl) => {
    try {
      return fileUrl.startsWith('file:') ? fs.existsSync(fileURLToPath(fileUrl)) : true;
    } catch (_) {
      return false;
    }
  });
  ipcMain.handle('fs:dataDir', () => dataDir());
  ipcMain.handle('fs:openDataDir', () => shell.openPath(dataDir()));

  ipcMain.handle('window:setMini', (_e, on) => setMiniMode(Boolean(on)));
  ipcMain.on('player:state', (_e, state) => {
    playerState = { ...playerState, ...state };
    updateTrayMenu();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

let quitting = false;
app.on('before-quit', async (e) => {
  if (quitting || !engineProc) return;
  e.preventDefault();
  quitting = true;
  await saveNow();
  try {
    if (engineProc && engineProc.stdin.writable) engineProc.stdin.write('EXIT\n');
  } catch (_) {
    /* ignore */
  }
  app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
