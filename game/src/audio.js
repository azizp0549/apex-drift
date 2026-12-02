// Synthesised sound: no audio files. A WebAudio engine hum follows the speed, a
// filtered noise loop is the tyre slide, and short oscillator blips are the countdown
// and the finish fanfare. Everything is created on the first user gesture.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      // Engine: two detuned saws through a lowpass, pitch follows speed.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 30;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const g2 = ctx.createGain();
      g2.gain.value = 0.4;
      engineOsc.connect(engineFilter);
      osc2.connect(g2);
      g2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      osc2.start();
      // Skid: looped white noise through a bandpass.
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 1.2;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(bp);
      bp.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, vol, when) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  return {
    ensure,
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    /** Call every frame with the player's speed (px/s), drifting flag and nitro flag. */
    update(speed, drifting, nitro, racing) {
      if (!ctx || muted) return;
      const f = Math.abs(speed);
      const target = racing ? 0.05 + Math.min(0.16, f / 520 * 0.16) : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + f * 0.28 + (nitro ? 40 : 0), ctx.currentTime, 0.06);
      engineFilter.frequency.setTargetAtTime(500 + f * 1.6, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(drifting ? 0.10 : 0, ctx.currentTime, 0.05);
    },
    countBeep(final) {
      blip(final ? 880 : 440, final ? 0.5 : 0.18, 0.25);
    },
    scrape() {
      blip(180, 0.12, 0.12);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.35, 0.22, i * 0.13));
    },
  };
}
