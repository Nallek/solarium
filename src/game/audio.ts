// Gentle procedural felt-chime / glass-marimba audio engine (F Lydian pentatonic)
const SCALE_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

class SereneAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private haptics = true;
  private lastNoteTime = 0;

  setOptions(soundEnabled: boolean, hapticsEnabled: boolean): void {
    this.enabled = soundEnabled;
    this.haptics = hapticsEnabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  haptic(ms = 8): void {
    if (!this.haptics) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore on unsupported devices
      }
    }
  }

  private playTone(freq: number, duration: number, volume: number, delay = 0, type: OscillatorType = 'sine'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + duration);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.14, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    osc2.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  playTap(): void {
    const now = performance.now();
    if (now - this.lastNoteTime < 110) return;
    this.lastNoteTime = now;
    const freq = SCALE_HZ[Math.floor(Math.random() * 5) + 1];
    this.playTone(freq, 0.55, 0.045);
    this.haptic(6);
  }

  playPlant(): void {
    this.playTone(329.63, 0.65, 0.055, 0);
    this.playTone(440.0, 0.75, 0.045, 0.07);
    this.haptic(10);
  }

  playHarvest(): void {
    this.playTone(523.25, 0.7, 0.05, 0);
    this.playTone(659.25, 0.85, 0.045, 0.08);
    this.haptic(8);
  }

  playNudge(): void {
    this.playTone(293.66, 0.45, 0.05, 0, 'triangle');
    this.playTone(440.0, 0.5, 0.035, 0.06);
    this.haptic(10);
  }

  playConjunction(isSyzygy: boolean): void {
    if (isSyzygy) {
      const chord = [261.63, 392.0, 493.88, 587.33, 783.99];
      chord.forEach((f, i) => this.playTone(f, 2.2, 0.048, i * 0.11));
      this.haptic(18);
    } else {
      const chord = [329.63, 440.0, 587.33];
      chord.forEach((f, i) => this.playTone(f, 1.5, 0.042, i * 0.09));
      this.haptic(12);
    }
  }

  playUnlock(): void {
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((f, i) => this.playTone(f, 1.3, 0.05, i * 0.095));
    this.haptic(15);
  }
}

export const audio = new SereneAudio();
