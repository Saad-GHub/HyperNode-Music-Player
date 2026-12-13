import React from 'react';
import { ListVideo, MessageSquareQuote, PictureInPicture2, Repeat, Repeat1, Shuffle, SlidersHorizontal, Volume, Volume1, Volume2, VolumeX } from 'lucide-react';
import { Artwork } from '@/components/artwork';
import { BackwardFill, ForwardFill, HyperNodeMark, PauseFill, PlayFill } from '@/components/icons';
import { IconButton } from '@/components/bits';
import { formatTime } from '@/lib/format';
import { usePlayer } from '@/state/player-context';

export function VolumeIcon({ level, className }) {
  const Icon = level === 0 ? VolumeX : level < 0.34 ? Volume : level < 0.67 ? Volume1 : Volume2;
  return <Icon className={className} />;
}

export default function PlayerBar() {
  const p = usePlayer();
  const { activeTrack, isPlaying, currentTime, duration, playbackMode } = p;
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const vol = p.muted ? 0 : p.volume;

  return (
    <header className="grid h-[68px] shrink-0 grid-cols-[1fr_minmax(360px,560px)_1fr] items-center gap-4 border-b border-black/40 bg-bar px-4">
      {/* Transport */}
      <div className="flex items-center gap-0.5">
        <IconButton onClick={p.shuffle} title="Shuffle playlist (Fisher–Yates)">
          <Shuffle className="h-[16px] w-[16px]" />
        </IconButton>
        <IconButton onClick={p.prev} title="Previous (Ctrl+←)" className="h-9 w-9">
          <BackwardFill className="h-[22px] w-[22px]" />
        </IconButton>
        <button
          onClick={p.togglePlayPause}
          title="Play / Pause (Space)"
          className="grid h-10 w-10 cursor-pointer place-items-center rounded-full text-white transition-transform hover:scale-105 active:scale-90"
        >
          {isPlaying ? <PauseFill className="h-[26px] w-[26px]" /> : <PlayFill className="h-[28px] w-[28px]" />}
        </button>
        <IconButton onClick={p.next} title="Next (Ctrl+→)" className="h-9 w-9">
          <ForwardFill className="h-[22px] w-[22px]" />
        </IconButton>
        <IconButton onClick={p.toggleRepeat} active={playbackMode === 'Repeat All'} title="Repeat All (Repeat Loop / CLL)">
          {playbackMode === 'Repeat All' ? <Repeat1 className="h-[17px] w-[17px]" /> : <Repeat className="h-[17px] w-[17px]" />}
        </IconButton>
      </div>

      {/* LCD */}
      <div className="group relative flex h-[50px] items-center overflow-hidden rounded-md border border-white/[0.06] bg-lcd">
        {activeTrack ? (
          <>
            <Artwork song={activeTrack} className="h-[50px] w-[50px]" rounded="rounded-none" glyphClass="h-5 w-5" />
            <div className="flex min-w-0 flex-1 flex-col items-center justify-center px-3 pb-1.5">
              <div className="w-full truncate text-center text-[13px] font-medium leading-tight">{activeTrack.title}</div>
              <div className="w-full truncate text-center text-[12px] leading-tight text-white/50">
                {activeTrack.artist}
                {activeTrack.album ? ` — ${activeTrack.album}` : ''}
              </div>
            </div>
            <span className="absolute left-[58px] top-1 text-[10px] tabular-nums text-white/40 opacity-0 transition-opacity group-hover:opacity-100">
              {formatTime(currentTime)}
            </span>
            <span className="absolute right-2 top-1 text-[10px] tabular-nums text-white/40 opacity-0 transition-opacity group-hover:opacity-100">
              -{formatTime(Math.max(0, duration - currentTime))}
            </span>
            <span className="absolute right-2 top-1 rounded-sm bg-white/[0.06] px-1 text-[9px] font-semibold uppercase tracking-wider text-white/40 transition-opacity group-hover:opacity-0">
              {playbackMode}
            </span>
            <input
              type="range"
              min="0"
              max={duration || 0}
              step="0.1"
              value={Math.min(currentTime, duration || 0)}
              onChange={(e) => p.seek(Number(e.target.value))}
              className="am-slider lcd absolute bottom-0 left-[50px] !rounded-none"
              style={{ '--p': progress, width: 'calc(100% - 50px)' }}
              aria-label="Seek"
            />
          </>
        ) : (
          <div className="flex w-full items-center justify-center gap-2 text-white/30">
            <HyperNodeMark className="h-5 w-5 opacity-60 grayscale" />
            <span className="text-[12px]">Not Playing</span>
          </div>
        )}
      </div>

      {/* Volume + panels */}
      <div className="flex items-center justify-end gap-1.5">
        <button onClick={p.toggleMute} className="cursor-pointer text-white/60 hover:text-white" title={p.muted ? 'Unmute' : 'Mute'}>
          <VolumeIcon level={vol} className="h-4 w-4" />
        </button>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={vol}
          onChange={(e) => p.setVol(Number(e.target.value))}
          className="am-slider w-20"
          style={{ '--p': vol * 100 }}
          title="Volume"
          aria-label="Volume"
        />
        <div className="mx-1 h-5 w-px bg-white/10" />
        <IconButton onClick={p.toggleEq} onMouseDown={(e) => e.stopPropagation()} active={p.eqOpen} title="Equalizer">
          <SlidersHorizontal className="h-[17px] w-[17px]" />
        </IconButton>
        <IconButton onClick={() => p.openSidePanel('lyrics')} active={p.sidePanel === 'lyrics'} title="Lyrics">
          <MessageSquareQuote className="h-[17px] w-[17px]" />
        </IconButton>
        <IconButton onClick={() => p.openSidePanel('next')} active={p.sidePanel === 'next' || p.sidePanel === 'history'} title="Playing Next">
          <ListVideo className="h-[18px] w-[18px]" />
        </IconButton>
        <IconButton onClick={() => p.setMini(true)} title="Mini Player">
          <PictureInPicture2 className="h-[17px] w-[17px]" />
        </IconButton>
      </div>
    </header>
  );
}
