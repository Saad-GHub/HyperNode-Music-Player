// Small formatting helpers shared across the UI.

export function sanitizePipe(val) {
  return String(val ?? '').replace(/[|\r\n]+/g, ' ').trim();
}

export function formatTime(secs) {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function parseDuration(str) {
  const parts = String(str || '').split(':').map(Number);
  if (parts.length === 0 || parts.some((n) => !Number.isFinite(n))) return 0;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

export function totalLength(rows) {
  const secs = rows.reduce((acc, s) => acc + parseDuration(s.duration), 0);
  if (secs >= 3600) return `${Math.floor(secs / 3600)} hr ${Math.floor((secs % 3600) / 60)} min`;
  if (secs >= 60) return `${Math.floor(secs / 60)} min`;
  return `${secs} sec`;
}

export function songsLabel(n) {
  return `${n} ${n === 1 ? 'song' : 'songs'}`;
}

export function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
