// Original sound, synthesised with WebAudio — no copied assets. Engine
// hum follows throttle, wind follows speed, and short blips mark rings,
// warnings, landings and wins. A gentle arpeggio plays on the title screen.
export function createAudio() {
  let ctx = null, master = null, engineOsc = null, engineGain = null, windSrc = null, windGain = null, windFilter = null;
  let musicTimer = null, musicOn = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      // Engine: two detuned sawtooths through a low-pass filter.
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
      const engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'sawtooth'; engineOsc2.frequency.value = 55.7;
      const engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 320;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(engineFilter); engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain); engineGain.connect(master);
      engineOsc.start(); engineOsc2.start();
      // Wind: looped noise buffer through a band-pass filter.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
      windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
      windSrc.start();
      return true;
    } catch { return false; }
  }

  function blip(freq, dur, type = 'sine', vol = 0.25, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    update(throttle, speed, stalled) {
      if (!ctx) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(48 + throttle * 70 + speed * 0.4, t, 0.1);
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.09, t, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.0016), t, 0.2);
      windFilter.frequency.setTargetAtTime(400 + speed * 9, t, 0.2);
      if (stalled) engineGain.gain.setTargetAtTime(0.03, t, 0.05);
    },
    ring() { blip(880, 0.18, 'sine', 0.3); blip(1318, 0.28, 'sine', 0.25, 0.09); },
    warn() { blip(220, 0.16, 'square', 0.12); },
    land() { blip(330, 0.12, 'triangle', 0.3); blip(494, 0.2, 'triangle', 0.3, 0.1); },
    crash() { blip(90, 0.5, 'sawtooth', 0.35); blip(55, 0.7, 'sawtooth', 0.3, 0.05); },
    win() { [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.35, 'triangle', 0.28, i * 0.12)); },
    click() { blip(660, 0.06, 'sine', 0.18); },
    startMusic() {
      if (!ensure() || musicOn) return;
      musicOn = true;
      const notes = [262, 330, 392, 494, 392, 330];
      let i = 0;
      musicTimer = setInterval(() => {
        if (!ctx) return;
        blip(notes[i % notes.length], 0.5, 'triangle', 0.07);
        i++;
      }, 340);
    },
    stopMusic() {
      musicOn = false;
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    },
  };
}
