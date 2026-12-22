// audio.js — every sound is synthesized with WebAudio: engine hum, drift
// squeal, item chimes, countdown beeps and a little island bassline. No files.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.musicStep = 0;
  }

  // Browsers only allow audio after a user gesture; call from clicks/keys.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // A sawtooth through a lowpass makes a passable little kart engine.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.18, freq = 900, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  click() { this.tone(660, 0.07, 'triangle', 0.16); }
  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.14); }
  pickup() { this.tone(740, 0.1, 'triangle', 0.2); this.tone(1108, 0.16, 'triangle', 0.2, null, 0.08); }
  boost() { this.noise(0.5, 0.2, 1400); this.tone(220, 0.45, 'sawtooth', 0.1, 660); }
  shieldUp() { this.tone(520, 0.25, 'sine', 0.18, 780); }
  slickDrop() { this.tone(300, 0.2, 'sine', 0.16, 140); }
  orbLaunch() { this.tone(980, 0.3, 'square', 0.1, 420); }
  hit() { this.noise(0.3, 0.26, 500); this.tone(160, 0.35, 'sawtooth', 0.16, 70); }
  shieldPop() { this.tone(900, 0.2, 'triangle', 0.2, 300); this.noise(0.15, 0.12, 2000); }
  lap() { this.tone(587, 0.14, 'triangle', 0.2); this.tone(880, 0.22, 'triangle', 0.2, null, 0.12); }
  finalLap() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.2, null, i * 0.11)); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.22, null, i * 0.16));
    this.noise(0.7, 0.08, 3000, 0.2);
  }

  // Per-frame: engine pitch follows speed; a two-bar bassline loops in races.
  update(dt, racing, speedRatio, drifting) {
    if (!this.ctx) return;
    const target = racing ? 0.05 + speedRatio * 0.05 : 0;
    this.engineGain.gain.value += (target - this.engineGain.gain.value) * Math.min(1, dt * 8);
    this.engineOsc.frequency.value = 55 + speedRatio * 165 + (drifting ? 18 : 0);
    if (!racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer <= 0) {
      this.musicTimer = 0.24;
      const bass = [110, 0, 110, 131, 0, 110, 0, 98, 110, 0, 110, 147, 131, 0, 98, 0];
      const note = bass[this.musicStep % bass.length];
      if (note) this.tone(note, 0.2, 'triangle', 0.11);
      if (this.musicStep % 8 === 4) this.noise(0.05, 0.045, 6000);
      this.musicStep++;
    }
  }
}
