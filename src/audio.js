// Procedural Web Audio sound engine (zero external audio files, 100% offline & iOS WKWebView safe)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.lastShotAt = 0;
    this.lastHitAt = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this._buildNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  setMuted(m) {
    this.muted = m;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _ready() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
    return true;
  }

  playShot(weaponType = 'commando') {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShotAt < 0.035) return;
    this.lastShotAt = now;

    // Punchy low oscillator thump
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = weaponType === 'breacher' ? 'sawtooth' : 'triangle';

    const baseFreq = weaponType === 'breacher' ? 145 : weaponType === 'recon' ? 240 : 190;
    const dur = weaponType === 'breacher' ? 0.16 : weaponType === 'recon' ? 0.065 : 0.095;
    osc.frequency.setValueAtTime(baseFreq * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(38, now + dur);

    oscGain.gain.setValueAtTime(weaponType === 'breacher' ? 0.24 : 0.14, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(oscGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    // Filtered noise crack
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(weaponType === 'breacher' ? 850 : 1600, now);
      filter.Q.value = 0.8;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(weaponType === 'breacher' ? 0.28 : 0.16, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 1.15);

      noise.connect(filter).connect(nGain).connect(this.ctx.destination);
      noise.start(now, Math.random() * 0.5, dur * 1.2);
    }
  }

  playDroneShot() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.06);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playHit(isCrit = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitAt < 0.03) return;
    this.lastHitAt = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isCrit ? 'square' : 'sine';
    osc.frequency.setValueAtTime(isCrit ? 620 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 220 : 90, now + 0.055);
    gain.gain.setValueAtTime(isCrit ? 0.1 : 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playZombieDeath(isBoss = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const dur = isBoss ? 0.65 : 0.18;
    osc.frequency.setValueAtTime(isBoss ? 120 : 170 + Math.random() * 40, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = isBoss ? 480 : 620;

    gain.gain.setValueAtTime(isBoss ? 0.28 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter).connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playExplosion(scale = 1) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const dur = 0.42 * scale;

    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + dur);
    oGain.gain.setValueAtTime(0.32, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(oGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + dur);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.35, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter).connect(nGain).connect(this.ctx.destination);
      src.start(now, 0, dur + 0.02);
    }
  }

  playDash() {
    if (!this._ready() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1900, now + 0.14);
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now, 0.1, 0.18);
  }

  playZap() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playPickup(kind = 'xp') {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    if (kind === 'medkit') {
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.06);
      osc.frequency.setValueAtTime(784, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      osc.frequency.setValueAtTime(740 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.06);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    }
  }

  playPlayerHurt() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playLevelUp() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  playWaveStart(isBoss = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const freqs = isBoss ? [110, 103.8, 98] : [220, 293.66];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isBoss ? 'sawtooth' : 'triangle';
      const t = now + i * 0.16;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(isBoss ? 0.16 : 0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.37);
    });
  }
}

export const sound = new SoundEngine();
