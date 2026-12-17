// All sounds are synthesized locally. The audio graph is created on the first opt-in.
function createFlightAudio() {
  let ctx, master, bus, windBus, air, gust, slip, noise, voice, reply, enabled = false;
  let speed = 0, dive = 0, storm = 0, playing = false, nextMix = 0;
  const last = Object.create(null);
  const cooldown = {rescue: 0.1, call: 2.4, miss: 0.85, flockShield: 0.65,
    dash: 0.45, pull: 0.5, graze: 0.28, guide: 1.6, deploy: 0.55, recall: 0.55};
  const clamp = x => Math.min(1, Math.max(0, Number(x) || 0));

  function gain(level, output) {
    const node = ctx.createGain();
    node.gain.value = level;
    node.connect(output);
    return node;
  }

  function band(frequency, q, output) {
    const node = ctx.createBiquadFilter();
    node.type = 'bandpass';
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(output);
    return node;
  }

  function wind(frequency, rate, offset, q = 0.76) {
    const volume = gain(0, windBus);
    const filter = band(frequency, q, volume);
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(filter);
    source.start(0, offset);
    return {level: volume.gain, hz: filter.frequency};
  }

  // One strained, falling call and a much shorter, throaty reply.
  function makeVoice(short) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * (short ? 0.18 : 0.37)), ctx.sampleRate);
    const out = buf.getChannelData(0);
    const breath = noise.getChannelData(short ? 1 : 0);
    let phase = 0, airNoise = 0, flutter = 0;
    for (let i = 0; i < out.length; i++) {
      const u = i / out.length;
      airNoise += (breath[i] - airNoise) * 0.29;
      flutter += (airNoise - flutter) * 0.021;
      const rasp = Math.sin((short ? 46 : 97) * u + 1.7 * Math.sin(13 * u));
      const contour = short ? 348 + 68 * Math.sin(3.9 * u) : 466 + 101 * Math.sin(4.5 * u) - 96 * u;
      const freq = contour + 20 * rasp + 173 * flutter + 67 * airNoise;
      phase += 2 * Math.PI * freq / ctx.sampleRate;
      const body = 0.29 * Math.sin(phase) + 0.27 * Math.sin(2 * phase + 0.6 * rasp)
        + 0.17 * Math.sin(3 * phase + rasp) + 0.11 * Math.sin(phase / 2);
      const env = Math.min(1, u * 10) * Math.pow(1 - u, 0.7);
      out[i] = env * (body * (0.78 + 0.23 * rasp + flutter) + 0.29 * airNoise);
    }
    return buf;
  }

  function call(rate, delay, level, buffer = voice) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(gain(level, bus));
    source.start(ctx.currentTime + delay);
  }

  // The first companion always answers in the same short, rising pair.
  function companion(level) {
    call(1.04, 0, level, reply);
    call(1.31, 0.17, level * 0.86, reply);
  }

  function init() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return false;
    ctx = new Context();
    master = gain(0, ctx.destination);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 8;
    limiter.ratio.value = 5;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.16;
    limiter.connect(master);
    bus = gain(1, limiter);

    // One quiet reflection gives the chimes a sense of depth without a reverb asset.
    const echo = ctx.createDelay(0.3);
    echo.delayTime.value = 0.186;
    echo.connect(gain(0.14, limiter));
    bus.connect(echo);

    noise = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 3.7), ctx.sampleRate);
    const left = noise.getChannelData(0), right = noise.getChannelData(1);
    for (let i = 0; i < left.length; i++) {
      const center = Math.random() - 0.5;
      left[i] = center + Math.random() - 0.5;
      right[i] = center + Math.random() - 0.5;
    }
    voice = makeVoice(false);
    reply = makeVoice(true);
    windBus = gain(1, bus);
    air = wind(420, 1, 0);
    gust = wind(180, 0.71, 1.5);
    slip = wind(970, 1.11, 2.1, 2.1);
    return true;
  }

  function enable(on) {
    if (!on && !ctx) return;
    try {
      if (!ctx && !init()) return;
      enabled = !!on;
      if (enabled && ctx.state !== 'running') ctx.resume().catch(() => {});
      master.gain.setTargetAtTime(enabled ? 0.74 : 0, ctx.currentTime, 0.012);
      nextMix = 0;
      mix(speed, storm, playing, dive);
    } catch (_) {
      // A browser or embedded viewer may disallow Web Audio. Flight still works.
      enabled = false;
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    }
  }

  function mix(s, w, active, downward = 0) {
    const changed = playing !== !!active;
    speed = clamp(s);
    storm = clamp(w);
    dive = clamp(downward);
    playing = !!active;
    if (!enabled) return;
    const t = ctx.currentTime;
    if (!changed && t < nextMix) return;
    nextMix = t + 1 / 24;
    const flutter = Math.sin(t * 1.7) * 0.08 + Math.sin(t * 4.1) * 0.04;
    // Airspeed drives the bass rumble. The higher whistle vanishes as wings open,
    // even while the flock carries its speed out of the dive.
    const rush = speed * (0.55 + 0.45 * speed);
    air.hz.setTargetAtTime(390 + 610 * speed + 490 * dive + 100 * storm, t, 0.1);
    air.level.setTargetAtTime(playing ? (0.063 + 0.124 * rush + 0.048 * dive) * (1 + flutter) : 0.004, t, 0.075);
    gust.hz.setTargetAtTime(135 + 115 * speed + 65 * flutter, t, 0.16);
    gust.level.setTargetAtTime(playing ? (0.052 + 0.30 * rush + 0.28 * storm) * (1 - flutter) : 0, t, 0.15);
    slip.hz.setTargetAtTime(810 + 920 * speed + 440 * dive + 220 * flutter, t, 0.075);
    slip.level.setTargetAtTime(playing ? dive * (0.022 + 0.062 * speed) : 0, t, 0.052);
  }

  function softenWind(t, hold, level = .54) {
    const volume = windBus.gain;
    volume.cancelScheduledValues(t);
    volume.setTargetAtTime(level, t, 0.028);
    volume.setTargetAtTime(1, t + hold, 0.16);
  }

  function envelope(time, attack, duration, level) {
    const node = gain(0, bus);
    node.gain.setValueAtTime(0, time);
    node.gain.linearRampToValueAtTime(level, time + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    return node;
  }

  function tone(hz, offset, duration, level, endHz = hz) {
    const t = ctx.currentTime + offset;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(endHz, t + duration * 0.8);
    osc.connect(envelope(t, 0.012, duration, level));
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  function chime(hz, offset, sustain, level) {
    tone(hz, offset, sustain, level);
    tone(hz * 2.008, offset, sustain * 0.34, level * 0.15);
  }

  function sweep(from, to, attack, duration, level, delay = 0) {
    const t = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = band(from, 1.1, envelope(t, attack, duration, level));
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration * 0.85);
    source.connect(filter);
    source.start(t, Math.random() * 1.8, duration);
  }

  // A soft downstroke followed by the shorter rustle of the flight feathers.
  function wingbeat(delay, strength) {
    sweep(460, 140, 0.036, 0.21, 0.55 * strength, delay);
    sweep(1690, 710, 0.021, 0.15, 0.19 * strength, delay + 0.025);
    sweep(780, 1260, 0.025, 0.1, 0.1 * strength, delay + 0.106);
  }

  function cue(name,flockSize=1) {
    if (!enabled) return;
    const t = ctx.currentTime;
    if (t - last[name] < (cooldown[name] || 0.15)) return;
    if (name === 'call' && (t - last.rescue < 0.65 || t - last.miss < 0.8)) return;
    if (name === 'deploy' || name === 'recall') {
      if (t - last.formation < 0.18) return;
      last.formation = t;
    }
    last[name] = t;
    switch (name) {
      case 'start':
        sweep(250, 1250, 0.21, 0.86, 0.29);
        wingbeat(0, .78);
        break;
      case 'call': {
        const rate = 0.91 + 0.15 * Math.random();
        softenWind(t, 0.42);
        call(rate, 0, 0.153);
        break;
      }
      case 'falter': {
        softenWind(t, 0.33);
        wingbeat(0, .72);
        call(1.02 + Math.random() * .08, .18, .145, reply);
        break;
      }
      case 'offer':
        softenWind(t,.61,.28);
        companion(.205);
        wingbeat(.29,.58);
        break;
      case 'hello':
      case 'bond':
      case 'lead':
        softenWind(t, .78, .28);
        companion(.205);
        call(.79, .47, .13, reply);
        wingbeat(.34, .58);
        wingbeat(.64, .34);
        break;
      case 'guide':
        companion(.14);
        break;
      case 'returnCall':
        softenWind(t,.53,.24);
        call(.79,0,.18,reply);
        wingbeat(.19,.45);
        break;
      case 'deploy':
        wingbeat(0, .58);
        wingbeat(.105, .32);
        break;
      case 'recall':
        sweep(370, 1280, .074, .2, .17);
        wingbeat(.08, .5);
        break;
      case 'bank':
        call(1.06, .05, .12, reply);
        chime(659.25, .075, .76, .072);
        if(flockSize>1)chime(880,.18,.58,.046);
        break;
      case 'leftBehind':
        call(.78, .14, .13);
        break;
      case 'open':
        softenWind(t, .53, .21);
        companion(.24);
        break;
      case 'lift':
        // Leave space for the second short call even on a very quick release.
        softenWind(t, .27, .36);
        wingbeat(0, .96);
        sweep(450, 98, .087, .74, .52, .06);
        wingbeat(.32, .61);
        break;
      case 'assist':
        wingbeat(.15, .68);
        wingbeat(.49, .83);
        call(.84, .59, .14, reply);
        break;
      case 'clear':
        softenWind(t, .76);
        chime(293.66, 0, 1.75, .065);
        chime(440, .22, 1.95, .055);
        call(1.16, .64, .105, reply);
        break;
      case 'missDive':
        softenWind(t, .49);
        sweep(750, 175, .055, .59, .185);
        call(.76, .12, .122);
        break;
      case 'rescue':
        softenWind(t, .61);
        wingbeat(0, 1.12);
        wingbeat(.23, .86);
        wingbeat(.45, .48);
        // Low, rising harmony under the wingbeats, then a distinct answering call.
        tone(220, 0, .68, .117, 293.66);
        tone(440, .13, .94, .075);
        call(1.12, .17, .25, reply);
        if(flockSize>1)call(.88, .36, .17, reply);
        break;
      case 'miss':
        // The flock continues at full volume while the bird falls out of earshot.
        sweep(750, 240, 0.046, 0.32, 0.105);
        call(0.8 + Math.random() * 0.08, 0.074, 0.051, reply);
        break;
      case 'flockShield':
        softenWind(t, 0.39);
        sweep(1260, 160, 0.023, 0.37, 0.48);
        sweep(960, 245, 0.029, 0.35, 0.29, 0.125);
        call(1.04, 0.055, 0.128);
        chime(440, 0.13, 0.79, 0.091);
        chime(659.25, 0.18, 0.84, 0.068);
        break;
      case 'graze':
        sweep(1550, 390, 0.03, 0.29, 0.34);
        tone(739.99, 0.045, 0.22, 0.043, 880);
        break;
      case 'hit':
        sweep(740, 95, 0.014, 0.47, 0.59);
        tone(174, 0, 0.37, 0.15, 69);
        break;
      case 'upgrade':
        [440, 587.33, 739.99, 987.77].forEach((f, i) => chime(f, i * 0.085, 1.18, 0.078));
        break;
      case 'choose':
        chime(587.33, 0, 0.43, 0.08);
        chime(880, 0.068, 0.61, 0.067);
        break;
      case 'storm':
        sweep(105, 410, 0.38, 1.7, 0.55);
        tone(146.83, 0, 1.55, 0.09, 110);
        tone(220, 0.18, 1.3, 0.055, 164.81);
        break;
      case 'win':
        [293.66, 440, 587.33, 739.99, 880, 1174.66].forEach((f, i) => chime(f, i * 0.123, 1.94, 0.073));
        break;
      case 'lose':
        [440, 329.63, 246.94].forEach((f, i) => tone(f, i * 0.2, 1.45, 0.075));
        break;
      case 'dash':
        sweep(195, 980, 0.072, 0.59, 0.49);
        sweep(600, 1880, 0.17, 0.71, 0.28, 0.043);
        break;
      case 'pull':
        sweep(1480, 220, 0.033, 0.54, 0.35);
        sweep(450, 98, 0.087, 0.74, 0.62, 0.021);
        sweep(660, 160, 0.032, 0.3, 0.25, 0.177);
        break;
    }
  }

  return {enable, mix, cue};
}
