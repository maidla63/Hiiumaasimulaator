// Procedural driving effects. One audio graph per context, all on the effects mixer.
const vehicleSounds = (() => {
  let graph, carBefore, gearBefore, brakeBefore, observed = false;
  const signalBefore = [undefined, undefined];
  const surface = {}, clamp = (n) => Math.max(0, Math.min(1, n));
  const paused = (onRealMap=false) => document.hidden || (mapOpen&&!onRealMap) || book.open || optionsPanel.open || workPanel || aid.open;
  function prepare() {
    try {
      if (!startAudio() || audioCtx.state !== "running") return null;
      if (graph?.ctx === audioCtx) return graph;
      const ctx = audioCtx, bus = ctx.createGain(), noise = ctx.createBufferSource();
      bus.gain.value = 0.72;
      bus.connect(audioGroups.effects);
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), samples = buffer.getChannelData(0);
      let seed = 0x16b8c2bd; // Independent of the world's seeded RNG.
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[i] = seed / 0x80000000 - 1;
      }
      noise.buffer = buffer;
      noise.loop = true;
      function band(type, frequency, q) {
        const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
        filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
        gain.gain.value = 0;
        noise.connect(filter).connect(gain).connect(bus);
        return { frequency: filter.frequency, gain: gain.gain };
      }
      function tone(type, frequency) {
        const source = ctx.createOscillator(), gain = ctx.createGain();
        source.type = type; source.frequency.value = frequency; gain.gain.value = 0;
        source.connect(gain).connect(bus);
        source.start();
        return { frequency: source.frequency, gain: gain.gain };
      }
      const wind = band("lowpass", 430, 0.6), gravel = band("bandpass", 890, 0.8);
      const skid = band("bandpass", 1650, 1.4), squeal = tone("triangle", 610);
      const mechanical = band("bandpass", 520, 0.8), bump = tone("sine", 100);
      const impact = band("lowpass", 280, 0.8), thud = tone("sine", 82);
      const click = band("bandpass", 2200, 2.2), playerClick = band("bandpass", 2200, 2.2);
      noise.start();
      const lanes = [wind, gravel, skid, squeal, mechanical, bump, impact, thud, click, playerClick];
      return graph = { ctx, wind, gravel, skid, squeal, mechanical, bump, impact, thud, click, playerClick, lanes, silenced: false };
    } catch { return null; } // Audio is optional.
  }
  function follow(param, value, t, lag = 0.05) {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
    else param.cancelScheduledValues(t);
    param.setTargetAtTime(value, t, lag);
  }
  function burst(param, peak, t, length) {
    // A gear change and the handbrake can share this lane a few milliseconds apart.
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
    else {
      const current = param.value;
      param.cancelScheduledValues(t);
      param.setValueAtTime(current, t);
    }
    param.linearRampToValueAtTime(peak, t + 0.004);
    param.exponentialRampToValueAtTime(0.0001, t + length);
    param.setValueAtTime(0, t + length + 0.003);
  }
  const pulses = {
    crash: [280, 0.28, 0.30, 82, 0.18], door: [420, 0.15, 0.15, 102, 0.08],
    handbrake: [980, 0.105, 0.11, 140, 0.04], shift: [1250, 0.075, 0.085, 165, 0.03],
  };
  function hit(kind, strength = 1, onRealMap=false) {
    if (paused(onRealMap)) return;
    const g = prepare();
    if (!g) return;
    g.silenced = false;
    const t = g.ctx.currentTime, [hz, amount, length, pitch, low] = pulses[kind];
    const noise = kind === "crash" ? g.impact : g.mechanical, tone = kind === "crash" ? g.thud : g.bump;
    noise.frequency.setValueAtTime(hz, t);
    tone.frequency.cancelScheduledValues(t);
    tone.frequency.setValueAtTime(pitch, t);
    tone.frequency.exponentialRampToValueAtTime(pitch * 0.58, t + length);
    burst(noise.gain, amount * strength, t, length);
    burst(tone.gain, low * strength, t, length * 0.8);
  }
  function indicator(on, distance, player = false) {
    const channel = +player;
    if (paused() || distance >= 22) {
      signalBefore[channel] = undefined;
      return;
    }
    const previous = signalBefore[channel];
    signalBefore[channel] = on;
    if (!(previous === undefined ? player && on : previous !== on)) return;
    const g = prepare();
    if (!g) return;
    g.silenced = false;
    const t = g.ctx.currentTime, click = player ? g.playerClick : g.click;
    click.frequency.setValueAtTime(on ? 2450 : 1750, t);
    burst(click.gain, (player ? 0.075 : 0.045) * (1 - distance / 25), t, 0.045);
  }
  function quiet() {
    observed = false;
    signalBefore.fill(undefined);
    if (!graph || graph.silenced) return;
    for (const lane of graph.lanes) follow(lane.gain, 0, graph.ctx.currentTime, 0.006);
    graph.silenced = true;
  }
  function tick(view) {
    if (paused(!!view)) return quiet();
    const car=view?view.car:s.car&&!craft&&myCar&&!myCar.userData.kit?.bike?myCar:null;
    const operable=car&&(view?!view.cutoff:carDamage()<100);
    const manual=operable&&(view||(!route.length&&motor.car===car&&ride.air<0.12));
    const sample=view?view:telemetry;
    const gear = manual ? sample.gear : null, handbrake = !!(manual && sample.handbrake);
    if (observed && car !== carBefore) hit("door",1,!!view);
    else if (observed && car) {
      if (gear !== null && gearBefore !== null && gear !== gearBefore) hit("shift",1,!!view);
      if (handbrake && !brakeBefore) hit("handbrake",1,!!view);
    }
    observed = true;
    carBefore = car; gearBefore = gear; brakeBefore = handbrake;
    const g = car ? prepare() : graph;
    if (!g) return;
    g.silenced = false;
    const t = g.ctx.currentTime, liveSpeed = operable ? (view?view.speed:Math.hypot(velocity,ride.side||0)*3.6) : 0;
    // Physics can stop updating telemetry when a car is totaled or a frame is skipped.
    const speed = manual ? Math.min(liveSpeed, sample.speed) : liveSpeed;
    // The production surface blends asphalt with gravel roads and narrow forest tracks.
    const ground = view ? view.ground : car && ride.air < 0.12 ? getSurfaceAt(s.x, s.y, surface) : null;
    const loose = ground ? clamp(ground.loose) : 0;
    const skid = manual && ground ? clamp((Math.abs(sample.slipAngle) - 0.08) * 2.1 +
      (handbrake ? 0.58 : sample.brake * 0.12)) * clamp(speed / 26) : 0;
    const hard = skid * (1 - loose * 0.86);
    const fade = speed < 0.02 ? 0.006 : 0.05;
    follow(g.wind.gain, 0.068 * clamp((speed - 16) / 135) ** 1.45, t, fade);
    follow(g.wind.frequency, 430 + Math.min(1000, speed * 7), t);
    follow(g.gravel.gain, 0.155 * loose * clamp((speed - 3) / 45) * (0.75 + skid * 0.6), t, fade);
    follow(g.gravel.frequency, ground?.name === "sand" || ground?.name === "grass" ? 560 : 890, t);
    follow(g.skid.gain, hard * 0.095, t, fade);
    follow(g.squeal.gain, hard * 0.032, t, fade);
    follow(g.squeal.frequency, 610 + Math.min(900, speed * 9) + hard * 180, t);
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) quiet(); });
  return { tick, quiet, indicator, crash: (speed) => hit("crash", clamp((speed - 5) / 19 + 0.22)) };
})();
