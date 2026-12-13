import React from 'react';
import { Ellipsis, FolderOpen, ListEnd, ListPlus, Sparkles } from 'lucide-react';
import { Artwork, coverStyle, coverUrlFor, useCovers } from '@/components/artwork';
import { Equalizer, HyperNodeMark, PauseFill, PlayFill } from '@/components/icons';
import { PrimaryPill, SecondaryPill } from '@/components/bits';
import Spectrum from '@/components/Spectrum';
import { cn } from '@/lib/utils';
import { usePlayer } from '@/state/player-context';

function SectionHead({ title, onSeeAll }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-[19px] font-bold tracking-tight">{title}</h2>
      {onSeeAll && (
        <button onClick={onSeeAll} className="cursor-pointer text-[13px] text-accent-red hover:underline">
          See All
        </button>
      )}
    </div>
  );
}

export function AlbumCard({ song, subtitle, onPlay, isCurrent, isPlaying, onMenu, round = false }) {
  return (
    <div
      className="group min-w-0"
      onContextMenu={(e) => {
        if (!onMenu) return;
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
    >
      <div className="relative">
        <Artwork
          song={song}
          className="aspect-square w-full shadow-lg shadow-black/25 transition-transform duration-300 group-hover:scale-[1.02]"
          rounded={round ? 'rounded-full' : 'rounded-lg'}
          glyphClass="h-1/3 w-1/3"
        />
        <div className={cn('absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/20', round ? 'rounded-full' : 'rounded-lg')} />
        <button
          onClick={onPlay}
          className={cn(
            'absolute bottom-2.5 left-2.5 grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-accent-red text-snow shadow-lg transition-all hover:scale-110',
            isCurrent && isPlaying ? 'opacity-100' : 'translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100'
          )}
          title="Play"
        >
          {isCurrent && isPlaying ? <PauseFill className="h-4 w-4" /> : <PlayFill className="ml-0.5 h-4 w-4" />}
        </button>
        {onMenu && (
          <button
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              onMenu(r.left, r.bottom + 4);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute bottom-2.5 right-2.5 grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-black/40 text-snow opacity-0 backdrop-blur-md transition-opacity hover:bg-black/60 group-hover:opacity-100"
            title="More"
          >
            <Ellipsis className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className={cn('mt-2 truncate text-[13px] font-medium', round && 'text-center', isCurrent && 'text-accent-red')}>{song.title}</div>
      <div className={cn('truncate text-[12px] text-white/50', round && 'text-center')}>{subtitle ?? song.artist}</div>
    </div>
  );
}

export default function ListenNow() {
  const p = usePlayer();
  const covers = useCovers();
  const { allLibrary, activeTrack, isPlaying, historyRows } = p;
  const heroTrack = activeTrack || allLibrary[0] || null;

  if (allLibrary.length === 0) {
    return (
      <div className="animate-fade-up">
        <h1 className="mb-5 text-[28px] font-bold tracking-tight">Listen Now</h1>
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-gradient-to-br from-accent-red/25 via-white/[0.04] to-[#5e5ce6]/20 p-10">
          <HyperNodeMark className="mb-5 h-16 w-16 drop-shadow-[0_10px_30px_rgba(250,45,72,0.45)]" />
          <h2 className="text-[26px] font-bold tracking-tight">Your music, fully offline.</h2>
          <p className="mt-2 max-w-md text-[14px] text-white/60">
            Pick a folder of MP3, WAV, FLAC, OGG or M4A files. Titles, artists, albums, durations and cover art are read straight from the files — nothing is uploaded.
          </p>
          <div className="mt-6 flex gap-2">
            <PrimaryPill onClick={p.handleScanFolder}>
              <FolderOpen className="h-4 w-4" /> Add Music Folder
            </PrimaryPill>
            <SecondaryPill onClick={p.handleLoadSamples}>
              <Sparkles className="h-4 w-4" /> Try Demo Tracks
            </SecondaryPill>
          </div>
        </div>
      </div>
    );
  }

  const isHeroCurrent = activeTrack?.id === heroTrack.id;

  return (
    <div className="animate-fade-up">
      <h1 className="mb-5 text-[28px] font-bold tracking-tight">Listen Now</h1>

      {/* Hero */}
      <div className="relative mb-9 overflow-hidden rounded-2xl border border-white/[0.06]">
        <div className="absolute inset-0 scale-125 opacity-60 blur-3xl" style={coverStyle(heroTrack.id, coverUrlFor(covers, heroTrack))} />
        <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/35 to-black/10" />
        <div className="relative flex items-center gap-7 p-7">
          <Artwork song={heroTrack} className="h-44 w-44 shadow-2xl shadow-black/40" rounded="rounded-xl" glyphClass="h-16 w-16" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/70">
              {activeTrack && isPlaying ? (
                <>
                  <Equalizer playing className="text-white" /> Now Playing
                </>
              ) : activeTrack ? (
                'Paused'
              ) : (
                'Start Listening'
              )}
            </div>
            <h2 className="mt-2 truncate text-[34px] font-bold leading-tight tracking-tight">{heroTrack.title}</h2>
            <p className="mt-1 truncate text-[15px] text-white/70">
              {heroTrack.artist}
              {heroTrack.album ? ` · ${heroTrack.album}` : ''}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                onClick={() => (isHeroCurrent ? p.togglePlayPause() : p.playFromLibrary(heroTrack))}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-[13px] font-semibold text-black transition-transform hover:scale-[1.03] active:scale-95"
              >
                {isHeroCurrent && isPlaying ? (
                  <>
                    <PauseFill className="h-4 w-4" /> Pause
                  </>
                ) : (
                  <>
                    <PlayFill className="h-4 w-4" /> Play
                  </>
                )}
              </button>
              <button
                onClick={() => p.addToPlaylist(heroTrack)}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-white/15 px-4 text-[13px] font-semibold backdrop-blur-md transition-colors hover:bg-white/25"
              >
                <ListPlus className="h-4 w-4" /> Add to Playlist
              </button>
              <button
                onClick={() => p.playNext(heroTrack)}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-white/15 px-4 text-[13px] font-semibold backdrop-blur-md transition-colors hover:bg-white/25"
              >
                <ListEnd className="h-4 w-4" /> Play Next
              </button>
            </div>
          </div>
          <Spectrum graph={p.audioGraph} playing={isPlaying && isHeroCurrent} className="hidden h-24 w-48 self-end xl:block" bars={28} color={p.theme === 'light' ? 'rgba(29,29,31,0.8)' : 'rgba(255,255,255,0.9)'} />
        </div>
      </div>

      <SectionHead title="Recently Added" onSeeAll={() => p.goTab('songs')} />
      <div className="mb-9 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-6">
        {[...allLibrary].reverse().slice(0, 12).map((s) => {
          const isCurrent = activeTrack?.id === s.id;
          return (
            <AlbumCard
              key={s.id}
              song={s}
              isCurrent={isCurrent}
              isPlaying={isPlaying}
              onPlay={() => (isCurrent ? p.togglePlayPause() : p.playFromLibrary(s))}
              onMenu={(x, y) => p.openMenuAt(x, y, p.libraryMenu(s))}
            />
          );
        })}
      </div>

      {historyRows.length > 0 && (
        <>
          <SectionHead title="Recently Played" onSeeAll={() => p.goTab('history')} />
          <div className="flex gap-4 overflow-x-auto pb-2">
            {historyRows.slice(0, 10).map((s, i) => (
              <button
                key={`${s.id}-${i}`}
                onClick={() => p.playFromLibrary(s)}
                className="group flex w-[260px] shrink-0 cursor-pointer items-center gap-3 rounded-lg bg-white/[0.04] p-2 text-left transition-colors hover:bg-white/[0.08]"
              >
                <Artwork song={s} className="h-12 w-12" rounded="rounded-md" glyphClass="h-5 w-5" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{s.title}</div>
                  <div className="truncate text-[12px] text-white/50">{s.artist}</div>
                </div>
                <PlayFill className="mr-1 h-4 w-4 text-transparent transition-colors group-hover:text-accent-red" />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
