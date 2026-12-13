import React from 'react';
import { FolderOpen, Music2, Search, Sparkles } from 'lucide-react';
import { DsTag, EmptyState, PrimaryPill, SecondaryPill } from '@/components/bits';
import { PlayFill } from '@/components/icons';
import TrackTable from '@/components/TrackTable';
import { songsLabel, totalLength } from '@/lib/format';
import { usePlayer } from '@/state/player-context';

export default function Songs() {
  const p = usePlayer();
  const { libraryRows, searchResults, searchQuery, sortState } = p;
  const searching = searchResults !== null;

  return (
    <div>
      <div className="mb-5 flex animate-fade-up items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-[28px] font-bold tracking-tight">{searching ? `Results for “${searchQuery}”` : 'Songs'}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-white/50">
            <span>
              {songsLabel(libraryRows.length)}
              {libraryRows.length > 0 && ` · ${totalLength(libraryRows)}`}
            </span>
            <DsTag>{searching ? 'Linear Search · O(N)' : 'Singly Linked List + Hash Index'}</DsTag>
            {!searching && sortState && <DsTag>Merge Sort by {sortState.field} · {sortState.comparisons} comparisons</DsTag>}
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          {libraryRows.length > 0 && (
            <PrimaryPill onClick={() => p.playFromLibrary(libraryRows[0])}>
              <PlayFill className="h-3.5 w-3.5" /> Play
            </PrimaryPill>
          )}
          <SecondaryPill onClick={p.handleScanFolder}>
            <FolderOpen className="h-4 w-4" /> Add Folder
          </SecondaryPill>
        </div>
      </div>

      {libraryRows.length === 0 ? (
        searching ? (
          <EmptyState icon={Search} title="No Results" text={`Nothing in your library matches “${searchQuery}”. Try a different title, artist or album.`} />
        ) : (
          <EmptyState icon={Music2} title="Your Library Is Empty" text="Add a folder of audio files from your computer to start building your library.">
            <PrimaryPill onClick={p.handleScanFolder}>
              <FolderOpen className="h-4 w-4" /> Add Music Folder
            </PrimaryPill>
            <SecondaryPill onClick={p.handleLoadSamples}>
              <Sparkles className="h-4 w-4" /> Demo Tracks
            </SecondaryPill>
          </EmptyState>
        )
      ) : (
        <TrackTable
          rows={libraryRows}
          currentId={p.activeTrack?.id}
          isPlaying={p.isPlaying}
          onPlay={p.playFromLibrary}
          onMenu={(s, x, y) => p.openMenuAt(x, y, p.libraryMenu(s))}
          showPlays
          sort={searching ? null : sortState ? { field: sortState.field, asc: sortState.ascending } : null}
          onSort={searching ? undefined : p.sortLibrary}
        />
      )}
    </div>
  );
}
