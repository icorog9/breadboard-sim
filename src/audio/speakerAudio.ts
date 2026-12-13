/**
 * Optional Web Audio API speaker playback synthesizer.
 * Zero-Fake Policy: Tone frequency and gain are driven strictly by
 * the real ngspice simulated output frequency & speaker RMS load power.
 * Always OFF by default until the user explicitly toggles audioEnabled on a Speaker.
 */
class SpeakerAudioController {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;

  update(enabled: boolean, freqHz: number | null, vRms: number | null, waveform: OscillatorType = 'sine') {
    if (!enabled || !freqHz || !vRms || vRms < 0.005 || freqHz < 20 || freqHz > 18000) {
      this.stop();
      return;
    }

    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      if (!this.osc || !this.gainNode) {
        this.osc = this.ctx.createOscillator();
        this.gainNode = this.ctx.createGain();
        this.osc.connect(this.gainNode);
        this.gainNode.connect(this.ctx.destination);
        this.osc.start();
      }

      this.osc.type = waveform;
      this.osc.frequency.setTargetAtTime(freqHz, this.ctx.currentTime, 0.02);
      // Safe comfortable output ceiling (max 0.18 gain) proportional to real RMS output
      const targetGain = Math.min(0.18, Math.max(0.005, vRms * 0.08));
      this.gainNode.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.03);
    } catch {
      this.stop();
    }
  }

  stop() {
    try {
      if (this.osc) {
        this.osc.stop();
        this.osc.disconnect();
        this.osc = null;
      }
      if (this.gainNode) {
        this.gainNode.disconnect();
        this.gainNode = null;
      }
    } catch {
      this.osc = null;
      this.gainNode = null;
    }
  }
}

export const speakerAudio = new SpeakerAudioController();
