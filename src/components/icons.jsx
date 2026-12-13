import React from 'react';

// Custom filled glyphs in the spirit of SF Symbols, for the transport controls.
// lucide-react covers the rest; these need solid, rounded shapes lucide doesn't ship.

const base = (props) => ({
  viewBox: '0 0 24 24',
  fill: 'currentColor',
  'aria-hidden': true,
  ...props
});

export function PlayFill(props) {
  return (
    <svg {...base(props)}>
      <path d="M7.2 4.6c0-1.2 1.3-1.9 2.3-1.3l10.4 6.4c1 .6 1 2 0 2.6L9.5 18.7c-1 .6-2.3-.1-2.3-1.3V4.6Z" transform="translate(-1 1)" />
    </svg>
  );
}

export function PauseFill(props) {
  return (
    <svg {...base(props)}>
      <rect x="5.5" y="4" width="4.6" height="16" rx="1.4" />
      <rect x="13.9" y="4" width="4.6" height="16" rx="1.4" />
    </svg>
  );
}

export function ForwardFill(props) {
  return (
    <svg {...base(props)}>
      <path d="M2.5 7.3c0-1 1.1-1.6 1.9-1l6.6 4.7c.7.5.7 1.5 0 2l-6.6 4.7c-.8.6-1.9 0-1.9-1V7.3Z" />
      <path d="M11.5 7.3c0-1 1.1-1.6 1.9-1l6.6 4.7c.7.5.7 1.5 0 2l-6.6 4.7c-.8.6-1.9 0-1.9-1V7.3Z" />
      <rect x="20" y="6" width="2" height="12" rx="1" />
    </svg>
  );
}

export function BackwardFill(props) {
  return (
    <svg {...base(props)} style={{ transform: 'scaleX(-1)', ...(props.style || {}) }}>
      <path d="M2.5 7.3c0-1 1.1-1.6 1.9-1l6.6 4.7c.7.5.7 1.5 0 2l-6.6 4.7c-.8.6-1.9 0-1.9-1V7.3Z" />
      <path d="M11.5 7.3c0-1 1.1-1.6 1.9-1l6.6 4.7c.7.5.7 1.5 0 2l-6.6 4.7c-.8.6-1.9 0-1.9-1V7.3Z" />
      <rect x="20" y="6" width="2" height="12" rx="1" />
    </svg>
  );
}

// The HyperNode mark: a music note whose two heads are linked nodes.
export function HyperNodeMark({ className, ...props }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden {...props}>
      <defs>
        <linearGradient id="hn-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5f6d" />
          <stop offset="1" stopColor="#e3123b" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#hn-g)" />
      <path d="M26 42V20.5l20-5V37" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 27l20-5" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".55" />
      <circle cx="20.5" cy="42.5" r="6.5" fill="#fff" />
      <circle cx="40.5" cy="37.5" r="6.5" fill="#fff" />
    </svg>
  );
}

// Animated equalizer shown next to the playing track.
export function Equalizer({ playing, className = '' }) {
  return (
    <span className={`inline-flex h-3 items-end gap-[2px] ${playing ? '' : 'eq-paused'} ${className}`}>
      {[0, 0.25, 0.5, 0.15].map((d, i) => (
        <span
          key={i}
          className="eq-bar block w-[3px] rounded-full bg-current"
          style={{ height: '100%', animationDelay: `${-d}s` }}
        />
      ))}
    </span>
  );
}
