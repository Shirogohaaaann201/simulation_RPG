/**
 * Zero-asset synthesized sound effects via Web Audio API.
 * Safely degrades to silent no-op if audio is unavailable or blocked.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // ignore
    }
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.08,
    delay = 0
  ): void {
    if (this.muted) return;
    try {
      if (!this.ctx) this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore
    }
  }

  public move(): void {
    this.playTone(260, 390, 0.09, 'sine', 0.07);
  }

  public click(): void {
    this.playTone(520, 440, 0.05, 'triangle', 0.045);
  }

  public coin(): void {
    this.playTone(740, 740, 0.08, 'triangle', 0.07, 0);
    this.playTone(988, 1080, 0.14, 'triangle', 0.07, 0.06);
  }

  public hit(): void {
    this.playTone(180, 65, 0.14, 'sawtooth', 0.08);
  }

  public sabotage(): void {
    this.playTone(300, 120, 0.18, 'square', 0.06);
    this.playTone(210, 95, 0.18, 'sawtooth', 0.05, 0.07);
  }

  public levelUp(): void {
    this.playTone(440, 440, 0.11, 'triangle', 0.08, 0);
    this.playTone(554, 554, 0.11, 'triangle', 0.08, 0.08);
    this.playTone(659, 659, 0.14, 'triangle', 0.08, 0.16);
    this.playTone(880, 880, 0.25, 'triangle', 0.09, 0.24);
  }

  public reach(): void {
    this.playTone(523, 523, 0.12, 'sawtooth', 0.055, 0);
    this.playTone(784, 784, 0.26, 'triangle', 0.08, 0.1);
  }

  public chapter(): void {
    this.playTone(220, 220, 0.25, 'sawtooth', 0.05, 0);
    this.playTone(330, 330, 0.3, 'triangle', 0.07, 0.12);
    this.playTone(440, 440, 0.4, 'triangle', 0.08, 0.24);
  }

  public victory(): void {
    this.playTone(523, 523, 0.14, 'triangle', 0.09, 0);
    this.playTone(659, 659, 0.14, 'triangle', 0.09, 0.11);
    this.playTone(784, 784, 0.14, 'triangle', 0.09, 0.22);
    this.playTone(1046, 1046, 0.45, 'triangle', 0.1, 0.33);
  }

  public defeat(): void {
    this.playTone(330, 220, 0.22, 'sawtooth', 0.06, 0);
    this.playTone(207, 130, 0.38, 'sawtooth', 0.06, 0.16);
  }
}

export const soundEngine = new SoundEngine();
