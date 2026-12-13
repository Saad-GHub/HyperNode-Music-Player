// Parses .lrc (synced) or plain-text lyrics into [{ time, text }].
// time is in seconds for synced lyrics and null for plain text.

const TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

export function parseLyrics(raw, synced) {
  if (!raw) return { synced: false, lines: [] };
  const text = String(raw).replace(/^﻿/, '');

  if (!synced) {
    return { synced: false, lines: text.split(/\r?\n/).map((t) => ({ time: null, text: t.trim() })) };
  }

  let offset = 0;
  const lines = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const off = /^\[offset:\s*([+-]?\d+)\]/i.exec(rawLine);
    if (off) {
      offset = Number(off[1]) / 1000;
      continue;
    }
    const times = [];
    let m;
    TAG.lastIndex = 0;
    while ((m = TAG.exec(rawLine)) !== null) {
      const frac = m[3] ? Number(m[3]) / 10 ** m[3].length : 0;
      times.push(Number(m[1]) * 60 + Number(m[2]) + frac);
    }
    if (times.length === 0) continue;
    const lyric = rawLine.replace(TAG, '').trim();
    for (const t of times) lines.push({ time: Math.max(0, t - offset), text: lyric });
  }
  lines.sort((a, b) => a.time - b.time);
  if (lines.length === 0) return parseLyrics(text, false);
  return { synced: true, lines };
}

// Index of the line that should be highlighted at time t (binary search).
export function activeLineIndex(lines, t) {
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t + 0.15) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}
