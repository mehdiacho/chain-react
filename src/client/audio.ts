/**
 * Procedural Web Audio synthesizer for Chain React SFX & ambient synth music.
 * Volume is 0..1 where 0.5 matches the original baseline level and 1.0 plays
 * significantly louder (~2.4x gain) through a soft limiter to prevent clipping.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxMaster: GainNode | null = null;
  private musicMaster: GainNode | null = null;

  private sfxVolume = 0.5;
  private musicVolume = 0.5;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.15;
      this.compressor.connect(this.ctx.destination);

      this.sfxMaster = this.ctx.createGain();
      this.sfxMaster.gain.value = this.mapSfxGain(this.sfxVolume);
      this.sfxMaster.connect(this.compressor);

      this.musicMaster = this.ctx.createGain();
      this.musicMaster.gain.value = this.mapMusicGain(this.musicVolume);
      this.musicMaster.connect(this.compressor);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Maps 0..1 slider to gain where:
   * - 0.0 -> 0
   * - 0.5 -> 1.0 (baseline)
   * - 1.0 -> 2.4 (noticeably louder at max)
   */
  private mapSfxGain(v: number): number {
    const clamped = Math.max(0, Math.min(1, v));
    if (clamped === 0) return 0;
    return clamped <= 0.5
      ? clamped * 2.0
      : 1.0 + (clamped - 0.5) * 2.8;
  }

  /**
   * Maps 0..1 slider to BGM master gain where:
   * - 0.0 -> 0
   * - 0.5 -> 0.065 (original baseline)
   * - 1.0 -> 0.22 (much fuller at max)
   */
  private mapMusicGain(v: number): number {
    const clamped = Math.max(0, Math.min(1, v));
    if (clamped === 0) return 0;
    return clamped <= 0.5
      ? clamped * 0.13
      : 0.065 + (clamped - 0.5) * 0.31;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.musicVolume > 0 && this.musicTimer === null) {
      this.startMusic();
    }
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.sfxMaster) {
      this.sfxMaster.gain.setTargetAtTime(
        this.mapSfxGain(this.sfxVolume),
        this.ctx.currentTime,
        0.02
      );
    }
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.musicMaster) {
      this.musicMaster.gain.setTargetAtTime(
        this.mapMusicGain(this.musicVolume),
        this.ctx.currentTime,
        0.03
      );
    }
    if (this.musicVolume > 0) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  playPlace(colorIndex: number): void {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMaster) return;

    const now = ctx.currentTime;
    const baseFreqs = [330, 392, 440, 523.25];
    const freq = baseFreqs[colorIndex % baseFreqs.length];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.08);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxMaster);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playExplosion(waveIndex: number): void {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMaster) return;

    const now = ctx.currentTime;
    const semitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semi = semitones[Math.min(waveIndex, semitones.length - 1)];
    const pitch = 220 * Math.pow(2, semi / 12);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    subGain.gain.setValueAtTime(0.24, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    sub.connect(subGain);
    subGain.connect(this.sfxMaster);
    sub.start(now);
    sub.stop(now + 0.19);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.5, now + 0.14);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(500, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMaster);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playElimination(): void {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMaster) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.45);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.45);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMaster);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  playWin(): void {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMaster) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.sfxMaster!);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  playPlayerJoin(): void {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMaster) return;
    const now = ctx.currentTime;
    [440, 587.33].forEach((freq, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.sfxMaster!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  playVoiceJoin(): void {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMaster) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.sfxMaster!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playVoiceLeave(): void {
    if (this.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMaster) return;
    const now = ctx.currentTime;
    [659.25, 440].forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(g);
      g.connect(this.sfxMaster!);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  startMusic(): void {
    if (this.musicVolume <= 0 || this.musicTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicMaster) return;

    const bassPattern = [73.42, 73.42, 87.31, 87.31, 65.41, 65.41, 82.41, 82.41];
    const arpPattern = [
      293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 293.66,
      261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 220.0,
    ];

    const stepMs = 272;
    this.musicTimer = window.setInterval(() => {
      if (this.musicVolume <= 0 || !this.ctx || !this.musicMaster) return;
      if (this.ctx.state !== "running") return;

      const now = this.ctx.currentTime;
      const step = this.musicStep++;

      const arpFreq = arpPattern[step % arpPattern.length];
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = "sine";
      osc.frequency.setValueAtTime(arpFreq, now);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1100, now);

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.45, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.musicMaster);
      osc.start(now);
      osc.stop(now + 0.26);

      if (step % 4 === 0) {
        const bassFreq = bassPattern[Math.floor(step / 4) % bassPattern.length];
        const bass = this.ctx.createOscillator();
        const bEnv = this.ctx.createGain();
        bass.type = "triangle";
        bass.frequency.setValueAtTime(bassFreq, now);
        bEnv.gain.setValueAtTime(0.001, now);
        bEnv.gain.linearRampToValueAtTime(0.6, now + 0.05);
        bEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        bass.connect(bEnv);
        bEnv.connect(this.musicMaster);
        bass.start(now);
        bass.stop(now + 0.98);
      }
    }, stepMs);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
