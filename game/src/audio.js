// Procedural sound: every thud, boom and splash is synthesised with the
// Web Audio API, so the game ships no audio files and stays fully offline.
// The context starts on the first click or key press, as browsers require.

export function createAudio() {
  let ctx = null;
  let noiseBuffer = null;
  let masterGain = null;
  let volume = 0.8;
  let muted = false;
  let lastCreakAt = 0;
  let lastClankAt = 0;

  function out() {
    if (!masterGain) {
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : volume;
      masterGain.connect(ctx.destination);
    }
    return masterGain;
  }

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      ctx = new Ctor();
      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      return false;
    }
  }

  function burst(freq, duration, gainValue, type = 'lowpass') {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.3), t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter).connect(gain).connect(out());
    src.start(t);
    src.stop(t + duration);
  }

  function tone(freq, duration, gainValue, slideTo) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(out());
    osc.start(t);
    osc.stop(t + duration);
  }

  return {
    unlock() { ensure(); },
    click() { tone(660, 0.06, 0.08); },
    place() { burst(420, 0.09, 0.12); tone(180, 0.08, 0.06, 120); },
    thud(strength = 0.5) { burst(180 + strength * 160, 0.16, 0.1 + strength * 0.14); },
    boom() { burst(900, 0.5, 0.32); tone(90, 0.45, 0.22, 38); },
    splash() { burst(1200, 0.28, 0.1, 'bandpass'); },
    win() { tone(523, 0.14, 0.12); setTimeout(() => tone(784, 0.2, 0.12), 110); },
    /** Steel-on-steel clank, rate-limited so collisions never machine-gun. */
    clank() {
      const now = performance.now();
      if (now - lastClankAt < 140) return;
      lastClankAt = now;
      tone(1240, 0.09, 0.07, 880);
      burst(2600, 0.05, 0.05, 'highpass');
    },
    /** Wood creak under load, rate-limited. */
    creak() {
      const now = performance.now();
      if (now - lastCreakAt < 260) return;
      lastCreakAt = now;
      tone(140, 0.16, 0.05, 96);
      burst(300, 0.12, 0.04);
    },
    /** A joint snapping: short dry crack. */
    snap() { burst(1800, 0.07, 0.16, 'bandpass'); },
    toggleMute() {
      muted = !muted;
      if (masterGain) masterGain.gain.value = muted ? 0 : volume;
      return muted;
    },
    muted() { return muted; },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, v));
      if (masterGain && !muted) masterGain.gain.value = volume;
    },
    volume() { return volume; },
  };
}
