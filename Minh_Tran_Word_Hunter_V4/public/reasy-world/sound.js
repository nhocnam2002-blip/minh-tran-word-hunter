// Short procedural samples. Noise envelopes model propulsion, pressure and embers.
export function audio(life) {
  let ctx,
    master,
    echo,
    active = 0,
    volume = 0.35;
  const cache = new Map(),
    played = new Map();
  try {
    volume = Number(localStorage.getItem("festivalVolume") ?? 0.35);
  } catch {}
  if (!Number.isFinite(volume) || volume < 0 || volume > 1) volume = 0.35;
  let previousLevel = -1;
  async function enable() {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.ratio.value = 18;
      master.connect(limiter).connect(ctx.destination);
      echo = ctx.createDelay();
      echo.delayTime.value = 0.24;
      const wet = ctx.createGain();
      wet.gain.value = 0.21;
      echo.connect(wet).connect(master);
    }
    await ctx.resume();
  }
  life.addEventListener("abort", () => ctx?.close());
  function sample(kind, n) {
    const key = kind + n;
    if (cache.has(key)) return cache.get(key);
    const rate = 24000,
      b = ctx.createBuffer(1, rate * (kind === "launch" ? 1 : 2), rate),
      data = b.getChannelData(0);
    let bass = 0,
      crackle = 0,
      phase = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        noise = Math.random() * 2 - 1;
      bass += 0.045 * (noise - bass);
      phase += (2 * Math.PI * (37 + n * 4 + 95 * Math.exp(-24 * t))) / rate;
      if (Math.random() < 0.003) crackle = Math.random();
      crackle *= 0.984;
      data[i] =
        kind === "boom"
          ? 0.52 * Math.sin(phase) * Math.exp(-8 * t) +
            1.8 * bass * Math.exp(-3 * t) +
            0.55 * noise * Math.exp(-19 * t)
          : kind === "launch"
            ? Math.sin(Math.PI * t) *
              (0.22 * Math.sin(2 * Math.PI * (580 * t + 520 * t * t)) +
                0.45 * noise +
                bass)
            : noise * crackle * Math.exp(-1.35 * t);
    }
    cache.set(key, b);
    return b;
  }
  function level(s, quiet) {
    if (!ctx) return;
    const value = !quiet && s.sound ? (volume * s.volume) / 100 : 0;
    if (value === previousLevel) return;
    previousLevel = value;
    master.gain.setTargetAtTime(value, ctx.currentTime, 0.03);
  }
  function play(s, id, kind, age, pan, zoom, seed, test = false) {
    if (
      ctx?.state !== "running" ||
      !s.sound ||
      !volume ||
      active >= 24 ||
      age < 0 ||
      age > 0.29 ||
      played.has(id)
    )
      return;
    played.set(id, Date.now());
    for (const [k, t] of played) if (Date.now() - t > 15000) played.delete(k);
    const source = ctx.createBufferSource(),
      g = ctx.createGain(),
      p = ctx.createStereoPanner();
    source.buffer = sample(kind, seed % 5);
    source.playbackRate.value = 0.96 + (seed % 9) * 0.01;
    g.gain.value =
      (s[kind] / 100) * Math.min(1.5, zoom) * (kind === "boom" ? 1.65 : 1);
    p.pan.value = s.spatial ? Math.max(-1, Math.min(1, pan)) : 0;
    source.connect(g).connect(p).connect(master);
    if (s.echo) p.connect(echo);
    if (test) level(s, false);
    active++;
    source.onended = () => {
      active--;
      source.disconnect();
      g.disconnect();
      p.disconnect();
    };
    source.start();
  }
  return {
    enable,
    play,
    level,
    get volume() {
      return volume;
    },
    set volume(v) {
      volume = v;
      try {
        localStorage.setItem("festivalVolume", v);
      } catch {}
    },
  };
}
