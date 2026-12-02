// audio.js — WebAudio-synthesised sound only: no audio files, no network.
// Engine hum (two detuned oscillators, pitch follows speed), skid noise,
// scrape burst, countdown beeps and GO. Everything is created lazily on
// the first user gesture, so autoplay policies never break the game.

export function makeAudio() {
  const audio = {
    ctx: null, engineOsc1: null, engineOsc2: null, engineGain: null,
    skidGain: null, muted: false, ready: false,
  };

  audio.init = function init() {
    if (audio.ready) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      audio.ctx = ctx;
      const gain = ctx.createGain();
      gain.gain.value = 0.0;
      gain.connect(ctx.destination);
      audio.engineGain = gain;
      const o1 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.value = 60;
      const o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.value = 90;
      const o2gain = ctx.createGain();
      o2gain.gain.value = 0.4;
      o1.connect(gain);
      o2.connect(o2gain);
      o2gain.connect(gain);
      o1.start();
      o2.start();
      audio.engineOsc1 = o1;
      audio.engineOsc2 = o2;
      // Skid: looped filtered noise, gain driven by drifting.
      const noise = ctx.createBufferSource();
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise.buffer = buf;
      noise.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 900;
      const sg = ctx.createGain();
      sg.gain.value = 0;
      noise.connect(filt);
      filt.connect(sg);
      sg.connect(ctx.destination);
      noise.start();
      audio.skidGain = sg;
      audio.ready = true;
    } catch (e) {
      audio.ready = false;
    }
  };

  audio.resume = function resume() {
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  };

  // Per-frame engine update: pitch + volume follow speed, skid follows drift.
  audio.update = function update(speed, topSpeed, drifting, racing) {
    if (!audio.ready || audio.muted) return;
    const t = audio.ctx.currentTime;
    const f = 55 + (speed / topSpeed) * 165;
    audio.engineOsc1.frequency.setTargetAtTime(f, t, 0.05);
    audio.engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, t, 0.05);
    audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + (speed / topSpeed) * 0.05 : 0.0, t, 0.08);
    if (audio.skidGain) {
      audio.skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0.0, t, 0.05);
    }
  };

  audio.beep = function beep(freq, dur, when = 0) {
    if (!audio.ready || audio.muted) return;
    try {
      const t = audio.ctx.currentTime + when;
      const o = audio.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      const g = audio.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(audio.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch (e) { /* sound is decoration; never break the game */ }
  };

  audio.scrape = function scrape() {
    if (!audio.ready || audio.muted) return;
    try {
      const t = audio.ctx.currentTime;
      const o = audio.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(70, t + 0.18);
      const g = audio.ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g);
      g.connect(audio.ctx.destination);
      o.start(t);
      o.stop(t + 0.22);
    } catch (e) { /* ignore */ }
  };

  return audio;
}
