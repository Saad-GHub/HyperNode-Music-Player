import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { ListEnd, ListPlus, Pencil, Repeat, Trash2 } from 'lucide-react';
import { CoverContext, coverUrlFor } from '@/components/artwork';
import ContextMenu from '@/components/ContextMenu';
import EqualizerPanel from '@/components/EqualizerPanel';
import { PlayFill } from '@/components/icons';
import MiniPlayer from '@/components/MiniPlayer';
import { ConfirmModal, FoldersModal, PromptModal, TrackModal } from '@/components/Modals';
import PlayerBar from '@/components/PlayerBar';
import SidePanel from '@/components/SidePanel';
import Sidebar from '@/components/Sidebar';
import { AudioGraph, EQ_PRESETS } from '@/lib/audio-graph';
import { sanitizePipe, songsLabel } from '@/lib/format';
import { parseLyrics } from '@/lib/lrc';
import { PlayerContext } from '@/state/player-context';
import { BrowseView, TopSongsView } from '@/views/Browse';
import { HistoryView, LoopView, PlaylistView } from '@/views/Collections';
import DsaLab from '@/views/DsaLab';
import ListenNow from '@/views/ListenNow';
import Songs from '@/views/Songs';

const api = window.hypernode;

function loadPref(key, fallback) {
  try {
    const raw = localStorage.getItem(`hn:${key}`);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}
function savePref(key, value) {
  try {
    localStorage.setItem(`hn:${key}`, JSON.stringify(value));
  } catch (_) {
    /* ignore */
  }
}

const emptyForm = { id: '', title: '', artist: '', album: '', duration: '', filePath: '' };

export default function App() {
  const audioRef = useRef(null);
  const graphRef = useRef(null);
  const searchRef = useRef(null);

  /* ── Engine + playback state ── */
  const [appState, setAppState] = useState(null);
  const [searchResults, setSearchResults] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('home');
  const [playbackMode, setPlaybackMode] = useState('Library');
  const [activeTrack, setActiveTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => loadPref('volume', 0.8));
  const [muted, setMuted] = useState(false);
  const [sortState, setSortState] = useState(null);

  /* ── UI state ── */
  const [theme, setTheme] = useState(() => loadPref('theme', 'dark'));
  const [sidePanel, setSidePanel] = useState(() => loadPref('sidePanel', 'next'));
  const [eq, setEqState] = useState(() => loadPref('eq', { enabled: false, preset: 'Flat', gains: [...EQ_PRESETS.Flat], preamp: 0 }));
  const [eqOpen, setEqOpen] = useState(false);
  const [miniMode, setMiniMode] = useState(false);
  const [menu, setMenu] = useState(null);
  const [modal, setModal] = useState(null); // { type: 'track'|'prompt'|'confirm', ... }
  const [covers, setCovers] = useState({});
  const [lyrics, setLyrics] = useState(null);
  const [traceLog, setTraceLog] = useState([]);

  // Latest values for callbacks registered once (media keys, tray, audio events)
  const live = useRef({});

  /* ───────────────────────── Engine bridge ───────────────────────── */

  const playTrackAudio = (song, modeLabel) => {
    if (!song) return;
    setActiveTrack(song);
    if (modeLabel) setPlaybackMode(modeLabel);
    const audio = audioRef.current;
    if (!audio) return;

    if (song.filePath) {
      graphRef.current?.resume();
      audio.src = song.filePath;
      audio.play().catch((err) => {
        if (err?.name !== 'AbortError') toast.error(`Couldn't play “${song.title}”`, { description: err.message });
      });
    } else {
      audio.pause();
      audio.removeAttribute('src');
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      toast.info(`“${song.title}” has no audio file attached`);
    }
  };

  const runCmd = async (cmdLine, { modeOnTrack, clearSearch = false, silent = false } = {}) => {
    try {
      const res = await api.sendCommand(cmdLine);
      if (res.library) setAppState(res);
      if (clearSearch) setSearchResults(null);
      if (Array.isArray(res.searchResults)) setSearchResults(res.searchResults);
      if (res.dsaTrace) {
        const entry = {
          cmd: String(cmdLine).split('|')[0],
          ...res.dsaTrace,
          ok: res.ok,
          message: res.message,
          time: new Date().toLocaleTimeString([], { hour12: false })
        };
        setTraceLog((log) => [entry, ...log].slice(0, 80));
      }
      if (!silent && !res.ok) toast.error(res.message);
      if (res.activeTrack) playTrackAudio(res.activeTrack, modeOnTrack || live.current.playbackMode);
      return res;
    } catch (err) {
      toast.error(err.message);
      return null;
    }
  };

  const query = (cmdLine) => runCmd(cmdLine, { silent: true });

  const refreshCovers = useCallback(async () => {
    try {
      setCovers((await api.getCovers()) || {});
    } catch (_) {
      /* optional */
    }
  }, []);

  useEffect(() => {
    runCmd('GET_STATE', { silent: true });
    refreshCovers();
    if (audioRef.current) audioRef.current.volume = volume;
    graphRef.current = new AudioGraph(audioRef.current);
  }, []);

  /* ───────────────────────── Derived data ───────────────────────── */

  const counts = appState?.counts || {};
  const allLibrary = appState?.library || [];
  const libraryRows = searchResults !== null ? searchResults : allLibrary;
  const playlistRows = appState?.playlist || [];
  const loopRows = appState?.loopList || [];
  const queueRows = appState?.queue || [];
  const historyRows = appState?.history || [];
  const playlists = appState?.playlists || [];
  const activePlaylist = appState?.activePlaylist || 'My Playlist';
  const lastTrace = traceLog[0] || null;

  // Changes whenever library content/order changes (not on play counts)
  const libraryVersion = useMemo(
    () => allLibrary.map((s) => `${s.id}\u0001${s.title}\u0001${s.artist}\u0001${s.album}`).join('\u0002'),
    [appState?.library]
  );

  live.current = { ...live.current, playbackMode, appState, libraryRows, activeTrack, isPlaying };

  /* ───────────────────────── Preferences & theme ───────────────────────── */

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
    document.documentElement.classList.toggle('dark', theme !== 'light');
    savePref('theme', theme);
  }, [theme]);
  useEffect(() => savePref('volume', volume), [volume]);
  useEffect(() => savePref('sidePanel', sidePanel), [sidePanel]);
  useEffect(() => {
    savePref('eq', eq);
    const g = graphRef.current;
    if (g && g.ctx) {
      g.setGains(eq.gains, eq.enabled);
      g.setPreamp(eq.preamp, eq.enabled);
    }
  }, [eq]);

  /* ───────────────────────── Library / file actions ───────────────────────── */

  const handleScanFolder = async () => {
    const off = api.onScanProgress(({ done, total, file }) => {
      toast.loading(`Importing ${done + 1} of ${total}`, { id: 'scan', description: file });
    });
    try {
      const res = await api.scanMusicFolder();
      if (res?.canceled) return;
      setAppState(res.state);
      setSearchResults(null);
      await refreshCovers();
      if (res.added > 0) {
        const extra = res.duplicates ? ` · ${res.duplicates} already in library` : '';
        toast.success(`Imported ${songsLabel(res.added)}`, { id: 'scan', description: `${res.folderPath}${extra}` });
        setActiveTab('songs');
      } else if (res.totalFound === 0) {
        toast.info('No audio files found in that folder', { id: 'scan' });
      } else {
        toast.info(`All ${res.totalFound} songs are already in your library`, { id: 'scan' });
      }
    } catch (err) {
      toast.error(err.message, { id: 'scan' });
    } finally {
      off();
    }
  };

  const handleLoadSamples = async () => {
    const res = await api.loadSampleTracks();
    setAppState(res.state);
    setSearchResults(null);
    toast.success(res.added > 0 ? `Loaded ${res.added} demo tracks` : 'Demo tracks are already in your library');
  };

  const openFoldersModal = async () => {
    setModal({ type: 'folders', folders: null, withoutFile: 0 });
    try {
      const res = await api.listMusicFolders();
      setModal((m) => (m?.type === 'folders' ? { ...m, folders: res.folders, withoutFile: res.withoutFile } : m));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const removeFolder = (folder) =>
    setModal({
      type: 'confirm',
      title: `Remove “${folder.name}”?`,
      text: `${songsLabel(folder.count)} from this folder will leave your library, playlists, loop and queue. The files on disk are not deleted.`,
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          const res = await api.removeMusicFolder(folder.path);
          setAppState(res.state);
          setSearchResults(null);
          if (res.removed > 0) {
            const removed = res.removed;
            toast.success(`Removed “${folder.name}”`, {
              description: songsLabel(removed),
              action: {
                label: 'Undo',
                onClick: async () => {
                  const r = await api.undoTimes(removed);
                  setAppState(r.state);
                  setSearchResults(null);
                  toast.success(`Restored ${songsLabel(r.restored)}`);
                }
              }
            });
          }
          if (res.failed > 0) toast.error(`${res.failed} songs could not be removed`);
        } catch (err) {
          toast.error(err.message);
        }
        openFoldersModal();
      }
    });

  const openAddModal = () => setModal({ type: 'track', isEditing: false, initial: emptyForm });
  const openEditModal = (song) =>
    setModal({
      type: 'track',
      isEditing: true,
      initial: { id: song.id, title: song.title, artist: song.artist, album: song.album, duration: song.duration, filePath: song.filePath || '' }
    });

  const submitTrack = async (form, isEditing) => {
    const fields = [form.id, form.title, form.artist, form.album, form.duration].map(sanitizePipe);
    const cmd = isEditing ? ['UPD_LIB', ...fields].join('|') : ['ADD_LIB', ...fields, sanitizePipe(form.filePath)].join('|');
    const res = await runCmd(cmd, { clearSearch: true });
    if (res?.ok) {
      toast.success(isEditing ? `Updated “${form.title}”` : `Added “${form.title}”`);
      setModal(null);
    }
  };

  /* ───────────────────────── Search (live, debounced) ───────────────────────── */

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      if (searchResults !== null) setSearchResults(null);
      return undefined;
    }
    const t = setTimeout(() => {
      runCmd(`SEARCH_LIB|${sanitizePipe(q)}`, { silent: true });
      setActiveTab('songs');
    }, 200);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const resetSearch = () => {
    setSearchQuery('');
    setSearchResults(null);
  };

  /* ───────────────────────── Track actions ───────────────────────── */

  const playFromLibrary = (s) => runCmd(`PUSH_HIST|${s.id}`, { modeOnTrack: 'Library', silent: true });

  const addToPlaylist = async (s, name) => {
    const target = name || activePlaylist;
    const switching = target !== activePlaylist;
    if (switching) await runCmd(`PL_SWITCH|${sanitizePipe(target)}`, { silent: true });
    const res = await runCmd(`ADD_PL|${s.id}`);
    if (switching) await runCmd(`PL_SWITCH|${sanitizePipe(activePlaylist)}`, { silent: true });
    if (res?.ok) toast.success(`Added to ${target}`, { description: s.title });
  };
  const addToLoop = async (s) => {
    const res = await runCmd(`ADD_CLL|${s.id}`);
    if (res?.ok) toast.success('Added to Repeat Loop', { description: s.title });
  };
  const playNext = async (s, silent = false) => {
    const res = await runCmd(`ENQUEUE|${s.id}`);
    if (res?.ok && !silent) toast.success('Playing Next', { description: s.title });
  };
  const undo = async () => {
    const res = await runCmd('UNDO', { clearSearch: true });
    if (res?.ok) toast.success('Undone', { description: res.message });
  };
  const redo = async () => {
    const res = await runCmd('REDO', { clearSearch: true });
    if (res?.ok) toast.success('Redone', { description: res.message });
  };
  const deleteTrack = async (s) => {
    const res = await runCmd(`DEL_LIB|${s.id}`, { clearSearch: true });
    if (res?.ok) toast.success(`Deleted “${s.title}”`, { action: { label: 'Undo', onClick: undo } });
  };
  const removeFromPlaylist = async (s) => {
    const res = await runCmd(`REM_PL|${s.id}`);
    if (res?.ok) toast.success(`Removed from ${activePlaylist}`, { description: s.title, action: { label: 'Undo', onClick: undo } });
  };
  const removeFromLoop = async (s) => {
    const res = await runCmd(`REM_CLL|${s.id}`);
    if (res?.ok) toast.success('Removed from Repeat Loop', { description: s.title, action: { label: 'Undo', onClick: undo } });
  };

  const sortLibrary = async (field, dir = 'asc') => {
    const res = await runCmd(`SORT_LIB|${field}|${dir}`, { silent: true });
    if (res?.sortStats) setSortState(res.sortStats);
    return res;
  };

  const libraryMenu = (s) => [
    { icon: PlayFill, label: 'Play', onClick: () => playFromLibrary(s) },
    { icon: ListEnd, label: 'Play Next', onClick: () => playNext(s) },
    'sep',
    { header: 'Add to Playlist' },
    ...playlists.map((pl) => ({ icon: ListPlus, label: pl.name, onClick: () => addToPlaylist(s, pl.name) })),
    { icon: Repeat, label: 'Repeat Loop', onClick: () => addToLoop(s) },
    'sep',
    { icon: Pencil, label: 'Edit Info…', onClick: () => openEditModal(s) },
    { icon: Trash2, label: 'Delete from Library', danger: true, onClick: () => deleteTrack(s) }
  ];

  const openMenuAt = (x, y, items) => setMenu({ x, y, items });

  /* ───────────────────────── Playlists (list of lists) ───────────────────────── */

  const openPlaylist = async (name) => {
    if (name !== activePlaylist) await runCmd(`PL_SWITCH|${sanitizePipe(name)}`, { silent: true });
    goTab('playlist');
  };
  const createPlaylist = () =>
    setModal({
      type: 'prompt',
      title: 'New Playlist',
      label: 'Name',
      initial: `Playlist ${playlists.length + 1}`,
      confirmLabel: 'Create',
      onSubmit: async (name) => {
        const res = await runCmd(`PL_CREATE|${sanitizePipe(name)}`);
        if (res?.ok) {
          setModal(null);
          goTab('playlist');
          toast.success(`Created “${name}”`);
        }
      }
    });
  const renamePlaylist = (name) =>
    setModal({
      type: 'prompt',
      title: 'Rename Playlist',
      label: 'New name',
      initial: name,
      confirmLabel: 'Rename',
      onSubmit: async (newName) => {
        const res = await runCmd(`PL_RENAME|${sanitizePipe(name)}|${sanitizePipe(newName)}`);
        if (res?.ok) setModal(null);
      }
    });
  const deletePlaylist = (name) =>
    setModal({
      type: 'confirm',
      title: `Delete “${name}”?`,
      text: 'The songs stay in your library — only this playlist is removed.',
      onConfirm: async () => {
        const res = await runCmd(`PL_DELETE|${sanitizePipe(name)}`);
        if (res?.ok) toast.success(`Deleted “${name}”`);
      }
    });

  const resetEverything = () =>
    setModal({
      type: 'confirm',
      title: 'Reset everything?',
      text: 'This clears the library, all playlists, the loop, queue, history and undo stacks. Your audio files on disk are not touched.',
      confirmLabel: 'Reset',
      onConfirm: async () => {
        const audio = audioRef.current;
        audio?.pause();
        audio?.removeAttribute('src');
        setActiveTrack(null);
        setIsPlaying(false);
        const res = await runCmd('RESET_ALL');
        if (res?.ok) toast.success('All structures cleared');
      }
    });

  /* ───────────────────────── Transport ───────────────────────── */

  const togglePlayPause = () => {
    const audio = audioRef.current;
    const { libraryRows: rows } = live.current;
    if (!audio || !audio.src) {
      if (rows[0]) playFromLibrary(rows[0]);
      return;
    }
    graphRef.current?.resume();
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  };

  const playAdjacentInLibrary = (delta) => {
    const { libraryRows: rows, activeTrack: cur } = live.current;
    if (rows.length === 0) return false;
    const i = cur ? rows.findIndex((s) => s.id === cur.id) : -1;
    const target = rows[i + delta];
    if (!target) return false;
    playFromLibrary(target);
    return true;
  };

  const advanceNextTrack = async () => {
    const { appState: st, playbackMode: mode } = live.current;
    if (st?.queue?.length > 0) {
      await runCmd('DEQUEUE', { modeOnTrack: 'Up Next', silent: true });
    } else if (mode === 'Repeat All' && st?.loopList?.length > 0) {
      await runCmd('NEXT_CLL', { modeOnTrack: 'Repeat All', silent: true });
    } else if (mode === 'Playlist' && st?.playlist?.length > 0) {
      const res = await runCmd('NEXT_PL', { modeOnTrack: 'Playlist', silent: true });
      if (res && !res.ok) toast.info('End of playlist');
    } else if (!playAdjacentInLibrary(1)) {
      toast.info('End of library');
    }
  };

  const goPrevious = () => {
    const audio = audioRef.current;
    const { appState: st, playbackMode: mode } = live.current;
    if (audio && audio.src && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    if (mode === 'Playlist' && st?.playlist?.length > 0) {
      runCmd('PREV_PL', { modeOnTrack: 'Playlist', silent: true });
    } else if (!playAdjacentInLibrary(-1) && audio && audio.src) {
      audio.currentTime = 0;
    }
  };

  const toggleRepeat = () => {
    if (playbackMode === 'Repeat All') {
      setPlaybackMode(playlistRows.length > 0 ? 'Playlist' : 'Library');
      toast('Repeat off');
    } else if (loopRows.length > 0) {
      setPlaybackMode('Repeat All');
      toast('Repeat All on', { description: 'Cycling through the Repeat Loop (circular list)' });
    } else {
      toast.info('Add songs to the Repeat Loop first');
    }
  };

  const shuffle = async () => {
    if (playlistRows.length < 2) {
      toast.info(`Add at least 2 songs to ${activePlaylist} to shuffle`);
      return;
    }
    const res = await runCmd('SHUFFLE_PL', { silent: true });
    if (res?.ok && res.playlist?.[0]) {
      await runCmd(`SELECT_PL|${res.playlist[0].id}`, { modeOnTrack: 'Playlist', silent: true });
      toast.success(`Shuffled ${activePlaylist}`, { description: 'Fisher–Yates over the DLL nodes' });
    }
  };

  const seek = (t) => {
    const audio = audioRef.current;
    if (audio && Number.isFinite(audio.duration)) audio.currentTime = t;
  };

  const setVol = (v) => {
    setVolume(v);
    setMuted(false);
    if (audioRef.current) {
      audioRef.current.volume = v;
      audioRef.current.muted = false;
    }
  };
  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    if (audioRef.current) audioRef.current.muted = m;
  };

  const setEq = (next) => {
    graphRef.current?.ensure();
    setEqState(next);
  };

  const setMini = async (on) => {
    const state = await api.setMiniMode(on);
    setMiniMode(state);
  };

  const goTab = (id) => {
    setActiveTab(id);
    setEqOpen(false);
    if (id !== 'songs' && searchResults !== null) resetSearch();
  };

  live.current.actions = { togglePlayPause, advanceNextTrack, goPrevious, undo, redo, seek };

  /* ───────────────────────── Lyrics ───────────────────────── */

  useEffect(() => {
    let alive = true;
    setLyrics(null);
    if (activeTrack?.filePath) {
      api.getLyrics(activeTrack.filePath).then((res) => {
        if (alive && res) setLyrics(parseLyrics(res.text, res.synced));
      });
    }
    return () => {
      alive = false;
    };
  }, [activeTrack?.id, activeTrack?.filePath]);

  /* ───────────────────────── OS integration: media keys, tray, mini ───────────────────────── */

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const a = () => live.current.actions;
    ms.setActionHandler('play', () => a().togglePlayPause());
    ms.setActionHandler('pause', () => a().togglePlayPause());
    ms.setActionHandler('nexttrack', () => a().advanceNextTrack());
    ms.setActionHandler('previoustrack', () => a().goPrevious());
    try {
      ms.setActionHandler('seekto', (d) => a().seek(d.seekTime));
    } catch (_) {
      /* unsupported */
    }
  }, []);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    if (!activeTrack) {
      ms.metadata = null;
      return;
    }
    const art = coverUrlFor(covers, activeTrack);
    ms.metadata = new window.MediaMetadata({
      title: activeTrack.title,
      artist: activeTrack.artist,
      album: activeTrack.album,
      artwork: art ? [{ src: art, sizes: '512x512' }] : []
    });
  }, [activeTrack, covers]);

  useEffect(() => {
    if (navigator.mediaSession) navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    api.reportPlayerState({ title: activeTrack?.title || '', artist: activeTrack?.artist || '', isPlaying });
    document.title = activeTrack ? `${isPlaying ? '▶ ' : ''}${activeTrack.title} — HyperNode` : 'HyperNode Music';
  }, [activeTrack, isPlaying]);

  useEffect(() => {
    const offControl = api.onControl((action) => {
      const a = live.current.actions;
      if (action === 'toggle') a.togglePlayPause();
      else if (action === 'next') a.advanceNextTrack();
      else if (action === 'prev') a.goPrevious();
    });
    const offMini = api.onMiniChanged((on) => setMiniMode(on));
    return () => {
      offControl();
      offMini();
    };
  }, []);

  /* ───────────────────────── Keyboard shortcuts ───────────────────────── */

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const mod = e.ctrlKey || e.metaKey;
      const a = live.current.actions;
      if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (typing || modal) return;
      if (e.code === 'Space') {
        e.preventDefault();
        a.togglePlayPause();
      } else if (mod && e.key === 'ArrowRight') a.advanceNextTrack();
      else if (mod && e.key === 'ArrowLeft') a.goPrevious();
      else if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        a.undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        a.redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  /* ───────────────────────── Context value ───────────────────────── */

  const ctx = {
    appState,
    counts,
    allLibrary,
    libraryRows,
    playlistRows,
    loopRows,
    queueRows,
    historyRows,
    playlists,
    activePlaylist,
    libraryVersion,
    activeTrack,
    isPlaying,
    currentTime,
    duration,
    playbackMode,
    volume,
    muted,
    searchQuery,
    setSearchQuery,
    searchResults,
    resetSearch,
    sortState,
    activeTab,
    goTab,
    theme,
    toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    lastTrace,
    traceLog,
    clearTrace: () => setTraceLog([]),
    runCmd,
    query,
    playFromLibrary,
    addToPlaylist,
    addToLoop,
    playNext,
    removeFromPlaylist,
    removeFromLoop,
    libraryMenu,
    openMenuAt,
    openPlaylist,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    handleScanFolder,
    handleLoadSamples,
    openFoldersModal,
    openAddModal,
    undo,
    redo,
    sortLibrary,
    resetEverything,
    togglePlayPause,
    next: advanceNextTrack,
    prev: goPrevious,
    toggleRepeat,
    shuffle,
    seek,
    setVol,
    toggleMute,
    eq,
    setEq,
    eqOpen,
    toggleEq: () => setEqOpen((o) => !o),
    sidePanel,
    openSidePanel: (name) => setSidePanel((cur) => (cur === name ? null : name)),
    setMini,
    lyrics,
    audioGraph: graphRef.current
  };

  const audioEl = (
    <audio
      ref={audioRef}
      onTimeUpdate={() => {
        const audio = audioRef.current;
        if (!audio) return;
        setCurrentTime(audio.currentTime || 0);
        setDuration(audio.duration || 0);
        if (navigator.mediaSession?.setPositionState && Number.isFinite(audio.duration) && audio.duration > 0) {
          try {
            navigator.mediaSession.setPositionState({ duration: audio.duration, position: audio.currentTime, playbackRate: 1 });
          } catch (_) {
            /* ignore */
          }
        }
      }}
      onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
      onPlay={() => {
        setIsPlaying(true);
        const g = graphRef.current;
        if (g) {
          g.resume();
          g.setGains(eq.gains, eq.enabled);
          g.setPreamp(eq.preamp, eq.enabled);
        }
      }}
      onPause={() => setIsPlaying(false)}
      onEnded={() => live.current.actions.advanceNextTrack()}
      onError={async () => {
        const src = audioRef.current?.getAttribute('src');
        if (!src) return;
        setIsPlaying(false);
        const exists = await api.fileExists(src);
        toast.error(exists ? 'This audio format could not be played' : 'Audio file not found', {
          description: exists ? undefined : 'It may have been moved or deleted. Re-import the folder or delete the song.'
        });
      }}
    />
  );

  const toaster = (
    <Toaster
      position="bottom-center"
      theme={theme}
      toastOptions={{
        classNames: {
          toast: '!bg-elevated/95 !backdrop-blur-xl !border-white/10 !text-white !rounded-xl !shadow-2xl',
          description: '!text-white/55',
          actionButton: '!bg-accent-red !text-snow'
        }
      }}
    />
  );

  return (
    <CoverContext.Provider value={covers}>
      <PlayerContext.Provider value={ctx}>
        {miniMode ? (
          <>
            {toaster}
            <MiniPlayer />
          </>
        ) : (
          <div className="relative flex h-screen overflow-hidden bg-surface text-white" onMouseDown={() => eqOpen && setEqOpen(false)}>
            {toaster}
            <Sidebar searchRef={searchRef} />
            <div className="flex min-w-0 flex-1 flex-col">
              <PlayerBar />
              <div className="flex min-h-0 flex-1">
                <main key={activeTab} className="min-w-0 flex-1 overflow-y-auto px-8 pb-10 pt-7">
                  {activeTab === 'home' && <ListenNow />}
                  {activeTab === 'top' && <TopSongsView />}
                  {activeTab === 'songs' && <Songs />}
                  {activeTab === 'artists' && <BrowseView field="artist" />}
                  {activeTab === 'albums' && <BrowseView field="album" />}
                  {activeTab === 'history' && <HistoryView />}
                  {activeTab === 'playlist' && <PlaylistView />}
                  {activeTab === 'loop' && <LoopView />}
                  {activeTab === 'lab' && <DsaLab />}
                </main>
                {sidePanel && <SidePanel />}
              </div>
            </div>
            {eqOpen && <EqualizerPanel />}
          </div>
        )}

        {menu && <ContextMenu menu={menu} onClose={() => setMenu(null)} />}

        {modal?.type === 'track' && (
          <TrackModal isEditing={modal.isEditing} initial={modal.initial} onClose={() => setModal(null)} onSubmit={(f) => submitTrack(f, modal.isEditing)} />
        )}
        {modal?.type === 'prompt' && (
          <PromptModal title={modal.title} label={modal.label} initial={modal.initial} confirmLabel={modal.confirmLabel} onClose={() => setModal(null)} onSubmit={modal.onSubmit} />
        )}
        {modal?.type === 'folders' && (
          <FoldersModal
            folders={modal.folders}
            withoutFile={modal.withoutFile}
            onClose={() => setModal(null)}
            onRemove={removeFolder}
            onAddFolder={() => {
              setModal(null);
              handleScanFolder();
            }}
          />
        )}
        {modal?.type === 'confirm' && (
          <ConfirmModal title={modal.title} text={modal.text} confirmLabel={modal.confirmLabel} onClose={() => setModal(null)} onConfirm={modal.onConfirm} />
        )}

        {audioEl}
      </PlayerContext.Provider>
    </CoverContext.Provider>
  );
}
