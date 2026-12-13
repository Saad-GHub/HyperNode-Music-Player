// Web Audio graph: <audio> -> 6-band EQ -> preamp -> analyser -> speakers.
// Created lazily on first play because browsers only allow an AudioContext
// to start after a user gesture.

export const EQ_BANDS = [
  { freq: 60, label: '60', type: 'lowshelf' },
  { freq: 230, label: '230', type: 'peaking' },
  { freq: 910, label: '910', type: 'peaking' },
  { freq: 3600, label: '3.6K', type: 'peaking' },
  { freq: 8000, label: '8K', type: 'peaking' },
  { freq: 14000, label: '14K', type: 'highshelf' }
];

export const EQ_PRESETS = {
  Flat: [0, 0, 0, 0, 0, 0],
  'Bass Booster': [6, 4, 1, 0, 0, 0],
  'Bass Reducer': [-6, -4, -1, 0, 0, 0],
  Vocal: [-2, -1, 2, 4, 3, 1],
  'Treble Booster': [0, 0, 0, 2, 4, 6],
  Rock: [4, 2, -1, 1, 3, 4],
  Electronic: [5, 3, 0, 1, 3, 5],
  Acoustic: [3, 2, 1, 2, 2, 1],
  Loudness: [5, 2, 0, 0, 2, 5]
};

export class AudioGraph {
  constructor(audio) {
    this.audio = audio;
    this.ctx = null;
    this.filters = [];
    this.analyser = null;
    this.preamp = null;
  }

  ensure() {
    if (this.ctx) return this;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return this;
    this.ctx = new Ctx();
    const source = this.ctx.createMediaElementSource(this.audio);
    this.filters = EQ_BANDS.map((b) => {
      const f = this.ctx.createBiquadFilter();
      f.type = b.type;
      f.frequency.value = b.freq;
      f.Q.value = 1.1;
      f.gain.value = 0;
      return f;
    });
    this.preamp = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;

    let node = source;
    for (const f of this.filters) {
      node.connect(f);
      node = f;
    }
    node.connect(this.preamp);
    this.preamp.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    return this;
  }

  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setGains(gains, enabled = true) {
    this.ensure();
    this.filters.forEach((f, i) => {
      f.gain.value = enabled ? gains[i] ?? 0 : 0;
    });
  }

  setPreamp(db, enabled = true) {
    this.ensure();
    if (this.preamp) this.preamp.gain.value = enabled ? 10 ** (db / 20) : 1;
  }

  // Fills `out` (Uint8Array) with frequency magnitudes; returns false if not ready
  readSpectrum(out) {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }
}
