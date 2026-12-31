export const patterns = [
  "Chrysanthemum",
  "Peony",
  "Willow",
  "Palm",
  "Ring",
  "Double",
  "Glitter",
  "Heart",
  "Fountain",
  "Fan",
];
export const defaults = {
  night: false,
  stars: true,
  moon: true,
  lights: true,
  shore: true,
  meteor: true,
  brightness: 60,
  auto: false,
  frequency: 45,
  density: 55,
  size: 55,
  palette: "Mix",
  pattern: "Chrysanthemum",
  sound: true,
  volume: 45,
  launch: 35,
  boom: 70,
  sparks: 45,
  spatial: true,
  echo: true,
  target: 0,
  end: 0,
  greeting: "HAPPY NEW YEAR!",
  year: "",
  since: 0,
  paused: 0,
};
export const initial = () => ({
  revision: 0,
  settings: { ...defaults },
  shots: [],
});
// Derive the current frame directly from server time, including late joins.
export function program(state, now) {
  const s = state.settings,
    time = s.paused || now,
    left = s.target ? s.target - time : Infinity;
  if (s.end && now >= s.end) return { s: defaults, shots: [], title: "" };
  let shots = state.shots.filter((x) => time - x.at < 6000 && time >= x.at);
  const add = (at, i, side, pattern, tier = 0) => {
    if (at <= time && time - at < 6000)
      shots.push({ at, seed: (at + i * 7919) >>> 0, side, pattern, tier });
  };
  const period = Math.round(2250 - s.frequency * 15);
  if (s.auto || left <= 300000) {
    const start = s.target ? s.target - 300000 : s.since;
    for (
      let i = Math.max(0, Math.floor((time - start - 8000) / period));
      i <= (time - start) / period;
      i++
    ) {
      const at = start + i * period,
        side = i % 2 ? 1 : -1;
      const warmup = s.target && at < s.target - 60000;
      if (s.target && at >= s.target && at < s.target + 30000) continue;
      add(at, i, side, s.pattern);
      if (warmup) continue;
      add(at + 180, i + 123, 0, s.pattern);
      add(at + 335, i + 512, -side, s.pattern);
      if (s.density >= 35) add(at + 590, i + 850, side, "Peony", 1);
      if (s.density >= 50) add(at + 725, i + 960, -side, "Ring", 1);
    }
  }
  if (left <= 10000 && left > -36000) {
    for (let i = 1; i <= 10; i++) add(s.target - i * 1000, i, 0, "Peony");
    for (let i = 0; i < 60; i++)
      for (let side = -1; side <= 1; side++)
        add(
          s.target + i * 500,
          i + side,
          side,
          patterns[i % 8],
          side && i % 2 ? 1 : 0,
        );
  }
  const title =
    left > 60000
      ? ""
      : left > 0
        ? String(Math.ceil(left / 1000))
        : left > -30000
          ? [s.greeting, s.year].join(" ")
          : "";
  return { s: { ...s, night: s.night || left <= 600000 }, shots, title, time };
}
