/**
 * Lightweight Web Audio API sound effects (no external audio assets required).
 */
(function (root) {
  'use strict';

  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.08, delay = 0) {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  root.HyukSound = {
    setEnabled(val) {
      enabled = Boolean(val);
    },
    isEnabled() {
      return enabled;
    },
    playMarkX() {
      playTone(340, 0.055, 'triangle', 0.05);
    },
    playClear() {
      playTone(250, 0.05, 'sine', 0.04);
    },
    playPlaceFace() {
      playTone(523.25, 0.09, 'sine', 0.08, 0);
      playTone(659.25, 0.11, 'sine', 0.07, 0.045);
    },
    playMistake() {
      playTone(220, 0.13, 'sawtooth', 0.05, 0);
      playTone(170, 0.18, 'sawtooth', 0.05, 0.09);
    },
    playHint() {
      playTone(587.33, 0.08, 'sine', 0.07, 0);
      playTone(880, 0.14, 'sine', 0.07, 0.07);
    },
    playWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => playTone(n, 0.22, 'sine', 0.09, idx * 0.09));
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
