/**
 * Lightweight Web Audio synthesizer for EduQuizz micro-feedback and Live Arena cues.
 * Respects user mute preference without external audio file dependencies.
 */

let audioCtx: AudioContext | null = null;
let isMuted = false;

function getContext(): AudioContext | null {
  if (isMuted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function setSoundMuted(muted: boolean): void {
  isMuted = muted;
}

export function getSoundMuted(): boolean {
  return isMuted;
}

function playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', gainVal = 0.08, delaySec = 0): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export const soundEngine = {
  click() {
    playTone(540, 0.06, 'triangle', 0.04);
  },
  join() {
    playTone(523.25, 0.1, 'sine', 0.06, 0);
    playTone(659.25, 0.14, 'sine', 0.06, 0.08);
  },
  correct() {
    playTone(587.33, 0.11, 'triangle', 0.08, 0);
    playTone(783.99, 0.13, 'triangle', 0.08, 0.09);
    playTone(1046.5, 0.22, 'sine', 0.08, 0.18);
  },
  wrong() {
    playTone(280, 0.14, 'sawtooth', 0.045, 0);
    playTone(220, 0.2, 'sawtooth', 0.045, 0.12);
  },
  tick() {
    playTone(880, 0.045, 'sine', 0.035);
  },
  podium() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => playTone(n, 0.25, 'triangle', 0.08, idx * 0.1));
  },
};
