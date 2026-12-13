import React from 'react';
import { X } from 'lucide-react';
import { EQ_BANDS, EQ_PRESETS } from '@/lib/audio-graph';
import { cn } from '@/lib/utils';
import { usePlayer } from '@/state/player-context';

// Vertical slider built from a rotated range input
function BandSlider({ value, onChange, label, disabled }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="text-[10px] tabular-nums text-white/45">{value > 0 ? `+${value}` : value}</span>
      <div className="relative h-32 w-6">
        <input
          type="range"
          min="-12"
          max="12"
          step="1"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="am-slider absolute left-1/2 top-1/2 w-32 -translate-x-1/2 -translate-y-1/2 -rotate-90 disabled:opacity-40"
          style={{ '--p': ((value + 12) / 24) * 100 }}
          aria-label={`${label} Hz`}
        />
      </div>
      <span className="text-[10px] font-medium text-white/55">{label}</span>
    </div>
  );
}

export default function EqualizerPanel() {
  const p = usePlayer();
  const { eq, setEq } = p;

  const setBand = (i, v) => {
    const gains = [...eq.gains];
    gains[i] = v;
    setEq({ ...eq, gains, preset: 'Manual' });
  };

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      className="absolute right-4 top-[76px] z-40 w-[420px] animate-pop rounded-xl border border-white/10 bg-elevated/95 p-4 shadow-2xl shadow-black/40 backdrop-blur-2xl"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h3 className="text-[15px] font-semibold">Equalizer</h3>
          <label className="flex cursor-pointer items-center gap-2 text-[12px] text-white/60">
            <span
              onClick={() => setEq({ ...eq, enabled: !eq.enabled })}
              className={cn('relative h-[18px] w-8 rounded-full transition-colors', eq.enabled ? 'bg-[#30d158]' : 'bg-white/20')}
            >
              <span className={cn('absolute top-[2px] h-[14px] w-[14px] rounded-full bg-snow shadow transition-all', eq.enabled ? 'left-[16px]' : 'left-[2px]')} />
            </span>
            On
          </label>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={eq.preset}
            onChange={(e) => {
              const name = e.target.value;
              if (EQ_PRESETS[name]) setEq({ ...eq, preset: name, gains: [...EQ_PRESETS[name]], enabled: true });
            }}
            className="h-7 cursor-pointer rounded-md border border-white/10 bg-white/[0.06] px-2 text-[12px] text-white outline-none"
          >
            {eq.preset === 'Manual' && <option value="Manual">Manual</option>}
            {Object.keys(EQ_PRESETS).map((name) => (
              <option key={name} value={name} className="bg-elevated">
                {name}
              </option>
            ))}
          </select>
          <button onClick={p.toggleEq} className="grid h-7 w-7 cursor-pointer place-items-center rounded-full bg-white/[0.08] text-white/60 hover:bg-white/15 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-end justify-between gap-1 rounded-lg bg-white/[0.03] px-3 py-3">
        <BandSlider label="PRE" value={eq.preamp} disabled={!eq.enabled} onChange={(v) => setEq({ ...eq, preamp: v })} />
        <div className="mx-1 h-28 w-px self-center bg-white/10" />
        {EQ_BANDS.map((b, i) => (
          <BandSlider key={b.freq} label={b.label} value={eq.gains[i]} disabled={!eq.enabled} onChange={(v) => setBand(i, v)} />
        ))}
      </div>
      <p className="mt-2 text-[11px] text-white/35">Web Audio BiquadFilter chain · gains in dB</p>
    </div>
  );
}
