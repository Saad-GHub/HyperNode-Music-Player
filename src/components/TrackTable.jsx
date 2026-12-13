import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Clock3, Ellipsis, GripVertical } from 'lucide-react';
import { Artwork } from '@/components/artwork';
import { Equalizer, PlayFill } from '@/components/icons';
import { cn } from '@/lib/utils';

/**
 * Apple-Music style song table.
 * - double-click / click on number plays
 * - right-click or ••• opens the context menu
 * - optional sortable headers (onSort) and drag-to-reorder (onReorder)
 */
export default function TrackTable({
  rows,
  currentId,
  isPlaying,
  onPlay,
  onMenu,
  showAlbum = true,
  showPlays = false,
  numbered = true,
  sort,
  onSort,
  onReorder
}) {
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);

  const template = [
    '36px',
    'minmax(0,2.2fr)',
    'minmax(0,1.3fr)',
    showAlbum ? 'minmax(0,1.3fr)' : null,
    showPlays ? '52px' : null,
    '56px',
    '36px'
  ]
    .filter(Boolean)
    .join(' ');

  const Header = ({ field, children, className }) => {
    const active = sort?.field === field;
    const clickable = Boolean(onSort);
    return (
      <button
        disabled={!clickable}
        onClick={() => onSort?.(field, active && sort.asc ? 'desc' : 'asc')}
        className={cn(
          'flex items-center gap-1 text-left disabled:cursor-default',
          clickable && 'cursor-pointer hover:text-white/70',
          active && 'text-white/75',
          className
        )}
        title={clickable ? `Sort by ${field} (Merge Sort)` : undefined}
      >
        {children}
        {active && (sort.asc ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
      </button>
    );
  };

  return (
    <div className="animate-fade-up">
      <div
        className="grid items-center gap-3 border-b border-white/[0.08] px-3 pb-2 text-[11px] font-medium text-white/40"
        style={{ gridTemplateColumns: template }}
      >
        <span className="text-center">{numbered ? '#' : ''}</span>
        <Header field="title">Title</Header>
        <Header field="artist">Artist</Header>
        {showAlbum && <Header field="album">Album</Header>}
        {showPlays && (
          <Header field="plays" className="justify-end">
            Plays
          </Header>
        )}
        <Header field="duration" className="justify-end">
          <Clock3 className="h-3.5 w-3.5" />
        </Header>
        <span />
      </div>

      <div className="mt-1">
        {rows.map((s, idx) => {
          const isCurrent = currentId === s.id;
          const isOver = onReorder && overIndex === idx && dragIndex !== null && dragIndex !== idx;
          return (
            <div
              key={`${s.id}-${idx}`}
              draggable={Boolean(onReorder)}
              onDragStart={(e) => {
                setDragIndex(idx);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                if (!onReorder || dragIndex === null) return;
                e.preventDefault();
                setOverIndex(idx);
              }}
              onDragLeave={() => setOverIndex((o) => (o === idx ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                if (onReorder && dragIndex !== null && dragIndex !== idx) onReorder(rows[dragIndex], idx);
                setDragIndex(null);
                setOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              onDoubleClick={() => onPlay(s)}
              onContextMenu={(e) => {
                e.preventDefault();
                onMenu(s, e.clientX, e.clientY, idx);
              }}
              style={{ gridTemplateColumns: template }}
              className={cn(
                'group relative grid cursor-default items-center gap-3 rounded-md px-3 py-1.5 text-[13px] transition-colors odd:bg-white/[0.025] hover:bg-white/[0.07]',
                isCurrent && 'bg-white/[0.09] odd:bg-white/[0.09]',
                dragIndex === idx && 'opacity-40',
                isOver && 'shadow-[inset_0_2px_0_0_var(--color-accent-red)]'
              )}
            >
              <button
                onClick={() => onPlay(s)}
                className="relative grid h-7 cursor-pointer place-items-center text-[12px] tabular-nums text-white/40"
                title="Play"
              >
                <span className="group-hover:hidden">
                  {isCurrent ? <Equalizer playing={isPlaying} className="text-accent-red" /> : numbered ? idx + 1 : ''}
                </span>
                <PlayFill className="hidden h-3.5 w-3.5 text-white group-hover:block" />
                {onReorder && (
                  <GripVertical className="absolute -left-3 hidden h-3.5 w-3.5 cursor-grab text-white/30 group-hover:block" />
                )}
              </button>

              <div className="flex min-w-0 items-center gap-3">
                <Artwork song={s} className="h-9 w-9" rounded="rounded" glyphClass="h-4 w-4" />
                <span className={cn('truncate font-medium', isCurrent ? 'text-accent-red' : 'text-white/95')}>{s.title}</span>
              </div>
              <span className="truncate text-white/55">{s.artist}</span>
              {showAlbum && <span className="truncate text-white/55">{s.album}</span>}
              {showPlays && <span className="text-right tabular-nums text-white/45">{s.plays ?? 0}</span>}
              <span className="text-right tabular-nums text-white/45">{s.duration}</span>
              <button
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  onMenu(s, r.left - 190, r.bottom + 4, idx);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-accent-red opacity-0 transition-opacity hover:bg-white/10 group-hover:opacity-100"
                title="More"
              >
                <Ellipsis className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
