// Procedural Web Audio soundscape — zero external files, offline & iOS-friendly

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
    this.windGain = null;
    this.stoneGain = null;
    this.stoneFilter = null;
    this.rainGain = null;
    this.ambientTimer = 0;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.initialized = true;

    const master = this.ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.72;
    master.connect(this.ctx.destination);
    this.master = master;

    // Create shared 2-second filtered noise buffer
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.4;
    }
    this.noiseBuffer = noiseBuffer;

    // Soft overcast wind
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 1.4;
    this.windFilter = windFilter;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.055;
    windSrc.connect(windFilter).connect(this.windGain).connect(master);
    windSrc.start();

    // Stone rolling rumble
    const stoneSrc = this.ctx.createBufferSource();
    stoneSrc.buffer = noiseBuffer;
    stoneSrc.loop = true;
    const stoneFilter = this.ctx.createBiquadFilter();
    stoneFilter.type = 'lowpass';
    stoneFilter.frequency.value = 150;
    this.stoneFilter = stoneFilter;
    this.stoneGain = this.ctx.createGain();
    this.stoneGain.gain.value = 0.0001;
    stoneSrc.connect(stoneFilter).connect(this.stoneGain).connect(master);
    stoneSrc.start();

    // Soft rain patina (Chapter 6)
    const rainBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const rData = rainBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      rData[i] = (Math.random() * 2 - 1) * 0.4;
    }
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = rainBuffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.7;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0001;
    rainSrc.connect(rainFilter).connect(this.rainGain).connect(master);
    rainSrc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  updateContinuous({ stoneSpeed, windStrength, rainLevel, time }) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const absSpeed = Math.min(Math.abs(stoneSpeed), 1.6);
    const targetStoneVol = absSpeed > 0.008 ? Math.min(0.28, absSpeed * 0.22) : 0.0001;
    this.stoneGain.gain.setTargetAtTime(targetStoneVol, now, 0.08);
    this.stoneFilter.frequency.setTargetAtTime(115 + absSpeed * 180, now, 0.08);

    const targetWind = 0.045 + windStrength * 0.16;
    this.windGain.gain.setTargetAtTime(targetWind, now, 0.2);
    this.windFilter.frequency.setTargetAtTime(
      280 + Math.sin(time * 0.35) * 80 + windStrength * 260,
      now,
      0.2
    );

    this.rainGain.gain.setTargetAtTime(rainLevel * 0.095 + 0.0001, now, 0.35);
  }

  playStep() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 720 + Math.random() * 260;
    filter.Q.value = 2.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random() * 1.2, 0.1);
  }

  playFeltNote(freq = 261.63, duration = 2.2, volume = 0.11) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(950, now);
    lpf.frequency.exponentialRampToValueAtTime(280, now + duration);

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(volume, now + 0.025);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(volume * 0.22, now + 0.018);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.55);

    osc1.connect(g1).connect(lpf);
    osc2.connect(g2).connect(lpf);
    lpf.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  playNoticeChime() {
    // Low, hollow descending minor-second sigh (definitely NOT a victory chime!)
    this.playFeltNote(233.08, 1.4, 0.08); // Bb3
    setTimeout(() => this.playFeltNote(220.0, 2.2, 0.085), 170); // A3
    setTimeout(() => this.playFeltNote(164.81, 2.4, 0.07), 340); // E3
  }

  playSlip() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.24);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random() * 0.8, 0.3);
  }

  playAckClick() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.06);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playThud(intensity = 0.6) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playCrowCaw() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.16);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 3.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(bp).connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playEndingChord() {
    // Warm melancholic Fmaj7 arpeggio
    const notes = [174.61, 220.0, 261.63, 329.63, 392.0];
    notes.forEach((f, i) => {
      setTimeout(() => this.playFeltNote(f, 4.2, 0.075), i * 320);
    });
  }
}
