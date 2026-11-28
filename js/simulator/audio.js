/**
 * Web Audio synthesizer for Piezo Buzzer hardware simulation.
 */
export class BuzzerAudio {
  constructor() {
    this.ctx = null;
    this.osc = null;
    this.gain = null;
    this.muted = false;
    this.activeFreq = 0;
    this.stopTimer = null;
  }

  ensureContext() {
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) {
      this.stopTone();
    }
  }

  playTone(freq = 880, durationMs = 0) {
    this.activeFreq = Math.max(30, Math.min(8000, Number(freq) || 440));
    if (this.muted) return;

    this.ensureContext();
    if (!this.ctx) return;

    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    if (!this.osc) {
      this.osc = this.ctx.createOscillator();
      this.gain = this.ctx.createGain();
      this.osc.type = "square";
      this.gain.gain.value = 0.045;
      this.osc.connect(this.gain);
      this.gain.connect(this.ctx.destination);
      this.osc.start();
    }

    this.osc.frequency.setTargetAtTime(this.activeFreq, this.ctx.currentTime, 0.008);

    if (durationMs > 0) {
      this.stopTimer = setTimeout(() => {
        this.stopTone();
      }, durationMs);
    }
  }

  stopTone() {
    this.activeFreq = 0;
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.osc) {
      try {
        this.osc.stop();
        this.osc.disconnect();
      } catch (_) {}
      this.osc = null;
      this.gain = null;
    }
  }
}
