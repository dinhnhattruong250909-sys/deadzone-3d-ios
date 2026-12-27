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
    const len = this.ctx.sampleRate * 1.4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _ready() {
    return !this.muted && this.ctx && this.ctx.state === 'running';
  }

  playShot(weaponType = 'commando') {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShotAt < 0.032) return;
    this.lastShotAt = now;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = weaponType === 'breacher' ? 'sawtooth' : 'triangle';

    const baseFreq = weaponType === 'breacher' ? 140 : weaponType === 'recon' ? 245 : 195;
    const dur = weaponType === 'breacher' ? 0.16 : weaponType === 'recon' ? 0.062 : 0.092;
    osc.frequency.setValueAtTime(baseFreq * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(36, now + dur);

    oscGain.gain.setValueAtTime(weaponType === 'breacher' ? 0.24 : 0.14, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(oscGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(weaponType === 'breacher' ? 880 : 1700, now);
      filter.Q.value = 0.85;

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
    osc.frequency.setValueAtTime(960, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.06);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playCryoNova() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    // Crystalline shimmering sweep
    [1320, 1760, 2240].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.03);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.42, now + 0.45);
      gain.gain.setValueAtTime(0.09, now + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.5);
    });
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2200, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      src.connect(filter).connect(g).connect(this.ctx.destination);
      src.start(now, 0, 0.36);
    }
  }

  playOrbitalStrike() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    // Deep sci-fi orbital laser drop + bass boom
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.65);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
    this.playExplosion(1.45);
  }

  playHit(isCrit = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitAt < 0.03) return;
    this.lastHitAt = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isCrit ? 'square' : 'sine';
    osc.frequency.setValueAtTime(isCrit ? 660 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 220 : 90, now + 0.055);
    gain.gain.setValueAtTime(isCrit ? 0.1 : 0.055, now);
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
    osc.frequency.setValueAtTime(isBoss ? 120 : 175 + Math.random() * 40, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = isBoss ? 480 : 620;

    gain.gain.setValueAtTime(isBoss ? 0.28 : 0.085, now);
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
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + dur);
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
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + dur);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.36, now);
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
    filter.frequency.exponentialRampToValueAtTime(1950, now + 0.14);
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
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
    gain.gain.setValueAtTime(0.085, now);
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
    if (kind === 'medkit' || kind === 'supply') {
      const notes = kind === 'supply' ? [523, 659, 784, 1046] : [523, 659, 784];
      notes.forEach((f, i) => osc.frequency.setValueAtTime(f, now + i * 0.06));
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      osc.frequency.setValueAtTime(760 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(1220, now + 0.06);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    }
  }

  playPlayerHurt(shielded = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = shielded ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(shielded ? 480 : 155, now);
    osc.frequency.exponentialRampToValueAtTime(shielded ? 180 : 52, now + 0.18);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playLevelUp() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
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
