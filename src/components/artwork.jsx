import React, { createContext, useContext } from 'react';
import { Music2 } from 'lucide-react';
import { cn } from '@/lib/utils';

// Real album art (extracted by main.js from file tags) is provided through
// CoverContext as { [fileUrl]: coverUrl }. Songs without embedded art get a
// stable generated cover derived from a hash of the track id.

export const CoverContext = createContext({});
export const useCovers = () => useContext(CoverContext);

export function coverUrlFor(covers, song) {
  return song?.filePath ? covers?.[song.filePath] || null : null;
}

function hash(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

const PALETTES = [
  ['#ff375f', '#ff9f0a'],
  ['#5e5ce6', '#bf5af2'],
  ['#0a84ff', '#64d2ff'],
  ['#30d158', '#0a84ff'],
  ['#ff2d55', '#5e5ce6'],
  ['#ff9f0a', '#ff375f'],
  ['#bf5af2', '#ff375f'],
  ['#64d2ff', '#30d158'],
  ['#ac8e68', '#ff9f0a'],
  ['#ff453a', '#bf5af2']
];

export function coverColors(id) {
  return PALETTES[hash(String(id)) % PALETTES.length];
}

export function coverStyle(id, url) {
  if (url) {
    return { backgroundImage: `url("${url}")`, backgroundSize: 'cover', backgroundPosition: 'center' };
  }
  const h = hash(String(id));
  const [a, b] = coverColors(id);
  const angle = (h >> 4) % 360;
  const x1 = 15 + ((h >> 8) % 50);
  const y1 = 10 + ((h >> 12) % 40);
  const x2 = 40 + ((h >> 16) % 50);
  const y2 = 50 + ((h >> 20) % 45);
  return {
    backgroundImage: [
      `radial-gradient(circle at ${x1}% ${y1}%, rgba(255,255,255,0.35), transparent 45%)`,
      `radial-gradient(circle at ${x2}% ${y2}%, rgba(0,0,0,0.28), transparent 55%)`,
      `linear-gradient(${angle}deg, ${a}, ${b})`
    ].join(',')
  };
}

export function Artwork({ song, id, className, rounded = 'rounded-md', showGlyph = true, glyphClass = 'h-[38%] w-[38%]' }) {
  const covers = useCovers();
  const key = song?.id ?? id;
  const url = coverUrlFor(covers, song);

  if (!key) {
    return (
      <div className={cn('grid shrink-0 place-items-center bg-placeholder text-white/40', rounded, className)}>
        <Music2 className={glyphClass} strokeWidth={1.75} />
      </div>
    );
  }
  return (
    <div
      className={cn(
        'relative grid shrink-0 place-items-center overflow-hidden text-snow shadow-[inset_0_0_0_0.5px_rgba(127,127,127,0.25)]',
        rounded,
        className
      )}
      style={coverStyle(key, url)}
      title={song?.title}
    >
      {showGlyph && !url && <Music2 className={cn('text-snow/85 drop-shadow', glyphClass)} strokeWidth={1.75} />}
    </div>
  );
}

// 2×2 mosaic used as playlist cover (like auto-generated playlist art).
export function Mosaic({ songs = [], className, rounded = 'rounded-xl' }) {
  const covers = useCovers();
  const four = songs.slice(0, 4);
  if (four.length < 4) {
    return <Artwork song={four[0]} className={className} rounded={rounded} glyphClass="h-1/3 w-1/3" />;
  }
  return (
    <div className={cn('grid shrink-0 grid-cols-2 grid-rows-2 overflow-hidden', rounded, className)}>
      {four.map((s) => (
        <div key={s.id} style={coverStyle(s.id, coverUrlFor(covers, s))} />
      ))}
    </div>
  );
}
