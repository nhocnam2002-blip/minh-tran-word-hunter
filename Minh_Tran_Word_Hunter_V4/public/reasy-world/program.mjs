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
  liveGreeting: "",
  year: "",
  since: 0,
  paused: 0,
};
export const initial = () => ({
  revision: 0,
  settings: { ...defaults },
  shots: [],
});
// Reasy's daily sky follows Vietnam (UTC+7), even on devices in other time zones.
const dayMs = 86400000, dawnMs = 6 * 3600000, duskMs = (19 * 60 + 40) * 60000;
export function vietnamSky(now) {
  const local = (now + 7 * 3600000) % dayMs;
  const night = local < dawnMs || local >= duskMs;
  const boundary = local < dawnMs ? dawnMs : local < duskMs ? duskMs : dayMs + dawnMs;
  return { night, next: now - local + boundary };
}

// Derive the current frame directly from server time, including late joins.
export function program(state, now) {
  if (state.settings.end && now >= state.settings.end) state = initial();
  const sky = vietnamSky(now);
  const s = state.settings,
    time = s.paused || now,
    left = s.target ? s.target - time : Infinity;
  const shots = state.shots.filter(
    (x) => x.at >= s.target && time >= x.at && time - x.at < 6000,
  );
  const add = (at, i, side, pattern, tier = 0) => {
    if (at <= time && time - at < 6000)
      shots.push({ at, seed: (at + i * 7919) >>> 0, side, pattern, tier });
  };
  const period = Math.round(2250 - s.frequency * 15);
  if (s.target ? left <= -30000 : s.auto) {
    const start = s.target ? s.target + 30000 : s.since;
    for (
      let i = Math.max(0, Math.floor((time - start - 8000) / period));
      i <= (time - start) / period;
      i++
    ) {
      const at = start + i * period,
        side = i % 2 ? 1 : -1;
      add(at, i, side, s.pattern);
      add(at + 180, i + 123, 0, s.pattern);
      add(at + 335, i + 512, -side, s.pattern);
      if (s.density >= 35) add(at + 590, i + 850, side, "Peony", 1);
      if (s.density >= 50) add(at + 725, i + 960, -side, "Ring", 1);
    }
  }
  if (left <= 0 && left > -36000) {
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
  const seconds = Math.ceil(left / 1000);
  const title =
    !s.target ? "" : left > 60000
      ? [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
          .map((n) => String(n).padStart(2, "0")).join(":")
      : left > 0
        ? String(Math.ceil(left / 1000))
        : left > -30000
          ? [s.greeting, s.year].join(" ")
          : "";
  // Only the event clock pauses. An expired show or manual override falls back to the daily sky.
  const ambient = s.skyUntil > now ? s.night : sky.night;
  const night = left <= 600000 || (s.auto && s.night) || ambient;
  return { s: { ...s, night }, shots, title, time, nextSky: sky.next };
}
