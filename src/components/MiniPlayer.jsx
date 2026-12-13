import React from 'react';
import { Maximize2 } from 'lucide-react';
import { Artwork, coverStyle, coverUrlFor, useCovers } from '@/components/artwork';
import { BackwardFill, ForwardFill, PauseFill, PlayFill } from '@/components/icons';
import { formatTime } from '@/lib/format';
import { usePlayer } from '@/state/player-context';

// Compact always-on-top player shown when the window is in mini mode.
export default function MiniPlayer() {
  const p = usePlayer();
  const covers = useCovers();
  const { activeTrack, isPlaying, currentTime, duration } = p;
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="relative flex h-screen select-none flex-col overflow-hidden bg-surface text-white">
      {activeTrack && (
        <div className="absolute inset-0 scale-150 opacity-40 blur-2xl" style={coverStyle(activeTrack.id, coverUrlFor(covers, activeTrack))} />
      )}
      <div className="absolute inset-0 bg-surface/60" />
      <div className="relative flex flex-1 items-center gap-3 px-3 pt-2">
        <Artwork song={activeTrack} className="h-[72px] w-[72px] shadow-lg" rounded="rounded-lg" glyphClass="h-7 w-7" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{activeTrack?.title || 'Not Playing'}</div>
          <div className="truncate text-[12px] text-white/55">{activeTrack?.artist || 'HyperNode Music'}</div>
          <div className="mt-2 flex items-center gap-1">
            <button onClick={p.prev} className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-white/80 hover:bg-white/10" title="Previous">
              <BackwardFill className="h-5 w-5" />
            </button>
            <button onClick={p.togglePlayPause} className="grid h-9 w-9 cursor-pointer place-items-center rounded-full hover:bg-white/10" title="Play / Pause">
              {isPlaying ? <PauseFill className="h-6 w-6" /> : <PlayFill className="h-6 w-6" />}
            </button>
            <button onClick={p.next} className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-white/80 hover:bg-white/10" title="Next">
              <ForwardFill className="h-5 w-5" />
            </button>
          </div>
        </div>
        <button onClick={() => p.setMini(false)} className="grid h-7 w-7 cursor-pointer place-items-center self-start rounded-md text-white/50 hover:bg-white/10 hover:text-white" title="Back to full player">
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="relative flex items-center gap-2 px-3 pb-2.5 pt-1">
        <span className="w-8 text-right text-[10px] tabular-nums text-white/45">{formatTime(currentTime)}</span>
        <input
          type="range"
          min="0"
          max={duration || 0}
          step="0.1"
          value={Math.min(currentTime, duration || 0)}
          onChange={(e) => p.seek(Number(e.target.value))}
          className="am-slider flex-1"
          style={{ '--p': progress }}
          aria-label="Seek"
        />
        <span className="w-8 text-[10px] tabular-nums text-white/45">{formatTime(duration)}</span>
      </div>
    </div>
  );
}
