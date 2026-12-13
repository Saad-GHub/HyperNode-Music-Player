import React, { useEffect, useRef } from 'react';

// Live frequency bars drawn from the Web Audio AnalyserNode.
export default function Spectrum({ graph, playing, className, bars = 48, color = 'rgba(255,255,255,0.9)' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const data = new Uint8Array(128);
    const levels = new Float32Array(bars);
    let raf = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const ready = playing && graph?.readSpectrum(data);
      const gap = 3;
      const bw = Math.max(2, (w - gap * (bars - 1)) / bars);
      for (let i = 0; i < bars; i++) {
        // log-ish mapping so low frequencies don't dominate
        const idx = Math.min(data.length - 1, Math.floor(Math.pow(i / bars, 1.6) * data.length * 0.85));
        const target = ready ? data[idx] / 255 : 0.04;
        levels[i] += (target - levels[i]) * 0.35;
        const bh = Math.max(2, levels[i] * h);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.35 + levels[i] * 0.65;
        const x = i * (bw + gap);
        const r = Math.min(bw / 2, 2);
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x, h - bh, bw, bh, r) : ctx.rect(x, h - bh, bw, bh);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [graph, playing, bars, color]);

  return <canvas ref={canvasRef} className={className} />;
}
