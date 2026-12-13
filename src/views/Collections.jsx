import React from 'react';
import { ArrowDown, ArrowUp, History, ListEnd, ListMusic, Pencil, Repeat, RotateCcw, Shuffle, Trash2 } from 'lucide-react';
import { Mosaic } from '@/components/artwork';
import { EmptyState, PrimaryPill, SecondaryPill } from '@/components/bits';
import CollectionHeader from '@/components/CollectionHeader';
import { BackwardFill, ForwardFill, PlayFill } from '@/components/icons';
import TrackTable from '@/components/TrackTable';
import { usePlayer } from '@/state/player-context';

const bigCover = 'h-[180px] w-[180px] shadow-2xl shadow-black/30';

export function PlaylistView() {
  const p = usePlayer();
  const { playlistRows, activePlaylist, appState } = p;
  const play = (s) => p.runCmd(`SELECT_PL|${s.id}`, { modeOnTrack: 'Playlist', silent: true });

  return (
    <div>
      <CollectionHeader
        cover={<Mosaic songs={playlistRows} className={bigCover} />}
        kind="Playlist"
        title={activePlaylist}
        tag="Doubly Linked List"
        rows={playlistRows}
        titleAction={
          <button
            onClick={() => p.renamePlaylist(activePlaylist)}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-white/40 hover:bg-white/10 hover:text-white"
            title="Rename playlist"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        }
      >
        <PrimaryPill disabled={playlistRows.length === 0} onClick={() => playlistRows[0] && play(playlistRows[0])}>
          <PlayFill className="h-3.5 w-3.5" /> Play
        </PrimaryPill>
        <SecondaryPill disabled={playlistRows.length < 2} onClick={p.shuffle}>
          <Shuffle className="h-4 w-4" /> Shuffle
        </SecondaryPill>
        <SecondaryPill disabled={playlistRows.length === 0} onClick={() => p.runCmd('PREV_PL', { modeOnTrack: 'Playlist', silent: true })}>
          <BackwardFill className="h-4 w-4" /> Previous
        </SecondaryPill>
        <SecondaryPill disabled={playlistRows.length === 0} onClick={() => p.runCmd('NEXT_PL', { modeOnTrack: 'Playlist', silent: true })}>
          Next <ForwardFill className="h-4 w-4" />
        </SecondaryPill>
      </CollectionHeader>

      {playlistRows.length === 0 ? (
        <EmptyState icon={ListMusic} title="No Songs Yet" text={`Right-click any song, or use its ••• menu, and choose “Add to ${activePlaylist}”.`}>
          <SecondaryPill onClick={() => p.goTab('songs')}>Browse Songs</SecondaryPill>
        </EmptyState>
      ) : (
        <>
          <p className="mb-2 text-[11px] text-white/35">Drag songs to reorder — each move relinks the DLL’s prev/next pointers.</p>
          <TrackTable
            rows={playlistRows}
            currentId={appState?.currentPlaylistId}
            isPlaying={p.isPlaying && p.activeTrack?.id === appState?.currentPlaylistId}
            onPlay={play}
            onReorder={(song, toIndex) => p.runCmd(`MOVE_PL|${song.id}|${toIndex}`, { silent: true })}
            onMenu={(s, x, y, idx) =>
              p.openMenuAt(x, y, [
                { icon: PlayFill, label: 'Play', onClick: () => play(s) },
                { icon: ListEnd, label: 'Play Next', onClick: () => p.playNext(s) },
                'sep',
                { icon: ArrowUp, label: 'Move Up', disabled: idx === 0, onClick: () => p.runCmd(`MOVE_PL|${s.id}|${idx - 1}`, { silent: true }) },
                { icon: ArrowDown, label: 'Move Down', disabled: idx === playlistRows.length - 1, onClick: () => p.runCmd(`MOVE_PL|${s.id}|${idx + 1}`, { silent: true }) },
                'sep',
                { icon: Trash2, label: `Remove from ${activePlaylist}`, danger: true, onClick: () => p.removeFromPlaylist(s) }
              ])
            }
          />
        </>
      )}
    </div>
  );
}

export function LoopView() {
  const p = usePlayer();
  const { loopRows, playbackMode, appState } = p;
  const play = (s) => p.runCmd(`SELECT_CLL|${s.id}`, { modeOnTrack: 'Repeat All', silent: true });

  return (
    <div>
      <CollectionHeader
        cover={
          <div className="relative">
            <Mosaic songs={loopRows} className={bigCover} />
            <div className="absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-full bg-black/50 text-snow backdrop-blur-md">
              <Repeat className="h-4 w-4" />
            </div>
          </div>
        }
        kind="Playlist"
        title="Repeat Loop"
        tag="Circular Linked List"
        rows={loopRows}
      >
        <PrimaryPill disabled={loopRows.length === 0} onClick={() => p.runCmd('NEXT_CLL', { modeOnTrack: 'Repeat All', silent: true })}>
          <PlayFill className="h-3.5 w-3.5" /> {playbackMode === 'Repeat All' ? 'Next in Loop' : 'Play Loop'}
        </PrimaryPill>
        <SecondaryPill onClick={p.toggleRepeat}>
          <Repeat className="h-4 w-4" /> {playbackMode === 'Repeat All' ? 'Repeat On' : 'Repeat Off'}
        </SecondaryPill>
      </CollectionHeader>

      {loopRows.length === 0 ? (
        <EmptyState icon={Repeat} title="Loop Is Empty" text="Add favourites with “Add to Repeat Loop”. They cycle endlessly when Repeat is on (tail→next = head).">
          <SecondaryPill onClick={() => p.goTab('songs')}>Browse Songs</SecondaryPill>
        </EmptyState>
      ) : (
        <TrackTable
          rows={loopRows}
          currentId={appState?.currentLoopId}
          isPlaying={p.isPlaying && p.activeTrack?.id === appState?.currentLoopId}
          onPlay={play}
          onMenu={(s, x, y) =>
            p.openMenuAt(x, y, [
              { icon: PlayFill, label: 'Play', onClick: () => play(s) },
              'sep',
              { icon: Trash2, label: 'Remove from Loop', danger: true, onClick: () => p.removeFromLoop(s) }
            ])
          }
        />
      )}
    </div>
  );
}

export function HistoryView() {
  const p = usePlayer();
  const { historyRows } = p;
  return (
    <div>
      <CollectionHeader
        cover={
          <div className={`grid place-items-center rounded-xl bg-gradient-to-br from-[#5e5ce6] to-[#bf5af2] ${bigCover}`}>
            <History className="h-16 w-16 text-snow/90" strokeWidth={1.5} />
          </div>
        }
        kind="Library"
        title="Recently Played"
        tag="Stack · LIFO"
        rows={historyRows}
      >
        <PrimaryPill disabled={historyRows.length === 0} onClick={() => p.runCmd('POP_HIST', { modeOnTrack: 'History', silent: true })}>
          <RotateCcw className="h-3.5 w-3.5" /> Replay Last (pop)
        </PrimaryPill>
      </CollectionHeader>
      {historyRows.length === 0 ? (
        <EmptyState icon={History} title="Nothing Played Yet" text="Songs you play will show up here, most recent (top of stack) first." />
      ) : (
        <TrackTable
          rows={historyRows}
          currentId={p.activeTrack?.id}
          isPlaying={p.isPlaying}
          onPlay={p.playFromLibrary}
          onMenu={(s, x, y) => p.openMenuAt(x, y, p.libraryMenu(s))}
        />
      )}
    </div>
  );
}
