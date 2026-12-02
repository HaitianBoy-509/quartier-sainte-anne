export function createSound() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let engine = null;
  let wind = null;

  function ensure() {
    if (!AudioContext) return null;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.42;
      master.connect(ctx.destination);
      const length = Math.floor(ctx.sampleRate * 0.4);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      startWind();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noise(duration, frequency, q, gain) {
    const audio = ensure();
    if (!audio) return;
    const source = audio.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const amp = audio.createGain();
    const now = audio.currentTime;
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start(now);
    source.stop(now + duration);
  }

  function tone(frequency, duration, type, gain, slide) {
    const audio = ensure();
    if (!audio) return;
    const osc = audio.createOscillator();
    osc.type = type;
    const amp = audio.createGain();
    const now = audio.currentTime;
    osc.frequency.setValueAtTime(frequency, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), now + duration);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(master);
    osc.start(now);
    osc.stop(now + duration);
  }

  function startWind() {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    const amp = ctx.createGain();
    amp.gain.value = 0.012;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start();
    wind = amp;
  }

  function shot(kind) {
    const heavy = kind === 'shotgun' || kind === 'sniper';
    const light = kind === 'pistol' || kind === 'revolver';
    noise(heavy ? 0.18 : 0.09, light ? 1800 : 900, 0.7, heavy ? 0.55 : 0.34);
    tone(heavy ? 90 : 140, heavy ? 0.16 : 0.07, 'triangle', heavy ? 0.28 : 0.16, 50);
  }

  return {
    unlock: ensure,
    shot,
    enemyShot(distance) {
      const far = Math.min(28, Math.max(2, distance));
      noise(0.12, 700, 0.6, 0.22 * (8 / far));
      tone(110, 0.08, 'sawtooth', 0.05 * (8 / far), 60);
    },
    hit() {
      tone(1400, 0.045, 'square', 0.05, 900);
    },
    hurt() {
      noise(0.16, 400, 0.8, 0.28);
      tone(70, 0.18, 'sine', 0.2, 40);
    },
    empty() {
      tone(180, 0.04, 'square', 0.04, 120);
    },
    pickup() {
      tone(520, 0.07, 'sine', 0.06, 760);
      tone(780, 0.09, 'sine', 0.04, 980);
    },
    door() {
      noise(0.06, 500, 1, 0.08);
    },
    step(running) {
      noise(0.045, running ? 900 : 600, 0.9, running ? 0.05 : 0.03);
    },
    down() {
      tone(90, 0.4, 'sine', 0.22, 36);
      noise(0.3, 240, 0.5, 0.2);
    },
    engine(speed) {
      const audio = ensure();
      if (!audio) return;
      if (!engine) {
        const osc = audio.createOscillator();
        osc.type = 'sawtooth';
        const filter = audio.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 180;
        const amp = audio.createGain();
        amp.gain.value = 0.0001;
        osc.connect(filter);
        filter.connect(amp);
        amp.connect(master);
        osc.start();
        engine = { osc, filter, amp };
      }
      const now = audio.currentTime;
      const moving = Math.abs(speed);
      engine.osc.frequency.setTargetAtTime(48 + moving * 7.5, now, 0.08);
      engine.filter.frequency.setTargetAtTime(140 + moving * 28, now, 0.08);
      engine.amp.gain.setTargetAtTime(moving > 0.2 ? 0.018 + moving * 0.004 : 0.0001, now, 0.08);
    },
  };
}
