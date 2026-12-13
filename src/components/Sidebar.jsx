import React from 'react';
import {
  Cpu,
  Disc3,
  FolderCog,
  FolderOpen,
  History,
  LayoutGrid,
  Mic2,
  Moon,
  Music2,
  Pencil,
  Plus,
  Redo2,
  Repeat,
  Search,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Undo2,
  X
} from 'lucide-react';
import { Mosaic } from '@/components/artwork';
import { HyperNodeMark } from '@/components/icons';
import { SectionLabel, SidebarItem } from '@/components/bits';
import { usePlayer } from '@/state/player-context';
import { cn } from '@/lib/utils';

export default function Sidebar({ searchRef }) {
  const p = usePlayer();
  const { counts, activeTab, goTab, playlists, activePlaylist, lastTrace } = p;

  const libraryById = (id) => p.allLibrary.find((s) => s.id === id);

  return (
    <aside className="flex w-[236px] shrink-0 flex-col border-r border-black/40 bg-sidebar px-3 pb-3 pt-4">
      <div className="mb-4 flex items-center gap-2.5 px-1.5">
        <HyperNodeMark className="h-8 w-8 drop-shadow-[0_4px_10px_rgba(250,45,72,0.35)]" />
        <div className="flex-1 leading-tight">
          <div className="text-[15px] font-semibold tracking-tight">HyperNode</div>
          <div className="text-[11px] text-white/40">Offline Music</div>
        </div>
        <button
          onClick={p.toggleTheme}
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-white/50 transition-colors hover:bg-white/[0.08] hover:text-white"
          title={p.theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          {p.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="relative mb-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
        <input
          ref={searchRef}
          type="text"
          value={p.searchQuery}
          onChange={(e) => p.setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && p.resetSearch()}
          placeholder="Search  (Ctrl+F)"
          className="h-[30px] w-full rounded-md border border-white/[0.06] bg-white/[0.07] pl-8 pr-7 text-[13px] text-white outline-none placeholder:text-white/35 focus:border-accent-red/60 focus:bg-white/[0.1]"
        />
        {p.searchQuery && (
          <button
            onClick={p.resetSearch}
            className="absolute right-1.5 top-1/2 grid h-4 w-4 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/30 text-sidebar hover:bg-white/50"
          >
            <X className="h-2.5 w-2.5" strokeWidth={3} />
          </button>
        )}
      </div>

      <nav className="-mx-1 flex-1 overflow-y-auto px-1">
        <SectionLabel>HyperNode</SectionLabel>
        <SidebarItem icon={LayoutGrid} label="Listen Now" active={activeTab === 'home'} onClick={() => goTab('home')} />
        <SidebarItem icon={Star} label="Top Songs" active={activeTab === 'top'} onClick={() => goTab('top')} />

        <SectionLabel>Library</SectionLabel>
        <SidebarItem icon={Music2} label="Songs" active={activeTab === 'songs'} count={counts.library ?? 0} onClick={() => goTab('songs')} />
        <SidebarItem icon={Mic2} label="Artists" active={activeTab === 'artists'} onClick={() => goTab('artists')} />
        <SidebarItem icon={Disc3} label="Albums" active={activeTab === 'albums'} onClick={() => goTab('albums')} />
        <SidebarItem icon={History} label="Recently Played" active={activeTab === 'history'} count={counts.history ?? 0} onClick={() => goTab('history')} />

        <SectionLabel
          action={
            <button onClick={p.createPlaylist} className="cursor-pointer rounded p-0.5 text-white/40 hover:bg-white/10 hover:text-white" title="New Playlist">
              <Plus className="h-3.5 w-3.5" />
            </button>
          }
        >
          Playlists
        </SectionLabel>
        <SidebarItem icon={Repeat} label="Repeat Loop" active={activeTab === 'loop'} count={counts.loop ?? 0} onClick={() => goTab('loop')} />
        {playlists.map((pl) => (
          <SidebarItem
            key={pl.name}
            label={pl.name}
            count={pl.count}
            active={activeTab === 'playlist' && pl.name === activePlaylist}
            onClick={() => p.openPlaylist(pl.name)}
            onContextMenu={(e) => {
              e.preventDefault();
              p.openMenuAt(e.clientX, e.clientY, [
                { icon: Pencil, label: 'Rename…', onClick: () => p.renamePlaylist(pl.name) },
                { icon: Trash2, label: 'Delete Playlist', danger: true, disabled: playlists.length <= 1, onClick: () => p.deletePlaylist(pl.name) }
              ]);
            }}
          >
            <Mosaic songs={pl.coverIds.map(libraryById).filter(Boolean)} className="h-[18px] w-[18px]" rounded="rounded-[4px]" />
          </SidebarItem>
        ))}
        <SidebarItem icon={Plus} label="New Playlist…" tint="text-white/45" onClick={p.createPlaylist} />

        <SectionLabel>Import</SectionLabel>
        <SidebarItem icon={FolderOpen} label="Add Music Folder…" tint="text-white/55" onClick={p.handleScanFolder} />
        <SidebarItem icon={FolderCog} label="Manage Folders…" tint="text-white/55" onClick={p.openFoldersModal} />
        <SidebarItem icon={Plus} label="Add Track Manually…" tint="text-white/55" onClick={p.openAddModal} />
        <SidebarItem icon={Sparkles} label="Load Demo Tracks" tint="text-white/55" onClick={p.handleLoadSamples} />

        <SectionLabel>Developer</SectionLabel>
        <SidebarItem icon={Cpu} label="Under the Hood" active={activeTab === 'lab'} tint="text-[#64d2ff]" onClick={() => goTab('lab')} />
      </nav>

      {/* Live engine trace — the last operation the C++ engine ran */}
      {lastTrace && (
        <button
          onClick={() => goTab('lab')}
          className="mt-2 cursor-pointer rounded-md border border-white/[0.06] bg-white/[0.03] px-2.5 py-2 text-left transition-colors hover:bg-white/[0.06]"
          title="Open Under the Hood"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-white/35">
            <span className="truncate">{lastTrace.structure}</span>
            <span className={cn('shrink-0 rounded px-1 font-mono normal-case tracking-normal', lastTrace.ok ? 'bg-[#30d158]/15 text-[#30d158]' : 'bg-[#ff453a]/15 text-[#ff6961]')}>
              {lastTrace.complexity}
            </span>
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-white/60">{lastTrace.operation}</div>
        </button>
      )}

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button
          onClick={p.undo}
          disabled={(counts.undo ?? 0) === 0}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-white/[0.06] bg-white/[0.03] px-2 py-1.5 text-[12px] text-white/70 transition-colors hover:bg-white/[0.07] disabled:cursor-default disabled:opacity-35"
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="h-3.5 w-3.5" /> Undo
          {(counts.undo ?? 0) > 0 && <span className="rounded-full bg-accent-red px-1.5 text-[10px] font-semibold tabular-nums text-snow">{counts.undo}</span>}
        </button>
        <button
          onClick={p.redo}
          disabled={(counts.redo ?? 0) === 0}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-white/[0.06] bg-white/[0.03] px-2 py-1.5 text-[12px] text-white/70 transition-colors hover:bg-white/[0.07] disabled:cursor-default disabled:opacity-35"
          title="Redo (Ctrl+Y)"
        >
          <Redo2 className="h-3.5 w-3.5" /> Redo
          {(counts.redo ?? 0) > 0 && <span className="rounded-full bg-white/20 px-1.5 text-[10px] font-semibold tabular-nums">{counts.redo}</span>}
        </button>
      </div>
    </aside>
  );
}
