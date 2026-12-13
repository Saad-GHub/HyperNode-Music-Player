import React, { useEffect, useMemo, useRef } from 'react';
import { History, ListEnd, MessageSquareQuote, X } from 'lucide-react';
import { Artwork } from '@/components/artwork';
import { Equalizer, ForwardFill } from '@/components/icons';
import { PrimaryPill, Segmented } from '@/components/bits';
import { activeLineIndex } from '@/lib/lrc';
import { cn } from '@/lib/utils';
import { usePlayer } from '@/state/player-context';

function MiniRow({ song, right, onDoubleClick, onRemove }) {
  return (
    <div onDoubleClick={onDoubleClick} className="group flex items-center gap-2.5 rounded-md p-1.5 transition-colors hover:bg-white/[0.06]">
      <Artwork song={song} className="h-9 w-9" rounded="rounded" glyphClass="h-4 w-4" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px]">{song.title}</div>
        <div className="truncate text-[12px] text-white/45">{song.artist}</div>
      </div>
      {onRemove ? (
        <>
          <span className="pr-1 text-[11px] tabular-nums text-white/30 group-hover:hidden">{right}</span>
          <button
            onClick={onRemove}
            className="hidden h-6 w-6 cursor-pointer place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white group-hover:grid"
            title="Remove from Up Next"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      ) : (
        <span className="pr-1 text-[11px] tabular-nums text-white/30">{right}</span>
      )}
    </div>
  );
}

function Lyrics() {
  const p = usePlayer();
  const { lyrics, currentTime, activeTrack } = p;
  const listRef = useRef(null);
  const active = useMemo(
    () => (lyrics?.synced ? activeLineIndex(lyrics.lines, currentTime) : -1),
    [lyrics, currentTime]
  );

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-line="${active}"]`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active]);

  if (!activeTrack) {
    return <PanelEmpty icon={MessageSquareQuote} title="Nothing Playing" text="Play a song to see its lyrics." />;
  }
  if (!lyrics || lyrics.lines.length === 0) {
    return (
      <PanelEmpty
        icon={MessageSquareQuote}
        title="No Lyrics"
        text="Put a .lrc (synced) or .txt file with the same name next to the audio file, e.g. “Song.mp3” + “Song.lrc”."
      />
    );
  }
  return (
    <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-6">
      {lyrics.lines.map((l, i) => (
        <button
          key={i}
          data-line={i}
          disabled={!lyrics.synced}
          onClick={() => lyrics.synced && p.seek(l.time)}
          className={cn(
            'block w-full text-left text-[19px] font-bold leading-snug tracking-tight transition-all duration-300',
            lyrics.synced ? 'cursor-pointer' : 'cursor-default text-[15px] font-medium text-white/80',
            lyrics.synced && (i === active ? 'scale-[1.02] text-white' : i < active ? 'text-white/30' : 'text-white/22 hover:text-white/45')
          )}
          style={lyrics.synced && i !== active ? { filter: 'blur(0.3px)' } : undefined}
        >
          {l.text || '♪'}
        </button>
      ))}
    </div>
  );
}

function PanelEmpty({ icon: Icon, title, text }) {
  return (
    <div className="px-6 py-12 text-center">
      <Icon className="mx-auto mb-2 h-7 w-7 text-white/20" />
      <div className="text-[13px] font-medium text-white/60">{title}</div>
      <div className="mt-1 text-[12px] text-white/35">{text}</div>
    </div>
  );
}

export default function SidePanel() {
  const p = usePlayer();
  const { sidePanel, activeTrack, isPlaying, queueRows, historyRows } = p;

  return (
    <aside className="flex w-[300px] shrink-0 animate-fade-up flex-col border-l border-black/40 bg-panel">
      <div className="p-3 pb-2">
        <Segmented
          className="w-full"
          value={sidePanel}
          onChange={p.openSidePanel}
          options={[
            ['next', 'Up Next'],
            ['history', 'History'],
            ['lyrics', 'Lyrics']
          ]}
        />
      </div>

      {sidePanel === 'lyrics' && <Lyrics />}

      {sidePanel === 'next' && (
        <>
          {activeTrack && (
            <div className="px-3 pb-2">
              <div className="mb-1.5 px-1 text-[11px] font-semibold text-white/40">Now Playing</div>
              <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.06] p-2">
                <Artwork song={activeTrack} className="h-10 w-10" rounded="rounded" glyphClass="h-4 w-4" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-accent-red">{activeTrack.title}</div>
                  <div className="truncate text-[12px] text-white/50">{activeTrack.artist}</div>
                </div>
                <Equalizer playing={isPlaying} className="mr-1 text-accent-red" />
              </div>
            </div>
          )}
          <div className="flex items-center justify-between px-4 pb-1 pt-2">
            <div className="text-[11px] font-semibold text-white/40">
              Up Next <span className="font-normal">· Queue (FIFO)</span>
            </div>
            {queueRows.length > 0 && (
              <button onClick={() => p.runCmd('CLEAR_QUEUE', { silent: true })} className="cursor-pointer text-[12px] text-accent-red hover:underline">
                Clear
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-3">
            {queueRows.length === 0 ? (
              <PanelEmpty icon={ListEnd} title="No Songs Queued" text="Use “Play Next” on any song to line it up here." />
            ) : (
              queueRows.map((s, i) => (
                <MiniRow
                  key={`${s.id}-${i}`}
                  song={s}
                  right={s.duration}
                  onDoubleClick={() => i === 0 && p.runCmd('DEQUEUE', { modeOnTrack: 'Up Next', silent: true })}
                  onRemove={() => p.runCmd(`REM_QUEUE|${i}`, { silent: true })}
                />
              ))
            )}
          </div>
          {queueRows.length > 0 && (
            <div className="border-t border-white/[0.06] p-3">
              <PrimaryPill className="w-full justify-center" onClick={() => p.runCmd('DEQUEUE', { modeOnTrack: 'Up Next', silent: true })}>
                <ForwardFill className="h-4 w-4" /> Play Next in Queue
              </PrimaryPill>
            </div>
          )}
        </>
      )}

      {sidePanel === 'history' && (
        <>
          <div className="flex items-center justify-between px-4 pb-1 pt-1">
            <div className="text-[11px] font-semibold text-white/40">
              Recently Played <span className="font-normal">· Stack (LIFO)</span>
            </div>
            {historyRows.length > 0 && (
              <button onClick={() => p.runCmd('POP_HIST', { modeOnTrack: 'History', silent: true })} className="cursor-pointer text-[12px] text-accent-red hover:underline">
                Replay Last
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-3">
            {historyRows.length === 0 ? (
              <PanelEmpty icon={History} title="No History" text="Songs you play will appear here." />
            ) : (
              historyRows.map((s, i) => <MiniRow key={`${s.id}-${i}`} song={s} right={i === 0 ? 'top' : ''} onDoubleClick={() => p.playFromLibrary(s)} />)
            )}
          </div>
        </>
      )}
    </aside>
  );
}
