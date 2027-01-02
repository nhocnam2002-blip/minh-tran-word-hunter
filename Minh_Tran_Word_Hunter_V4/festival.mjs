import { initial, defaults, patterns, vietnamSky } from "./public/reasy-world/program.mjs";
function valid(key, v) {
  if (key === "target" || key === "end")
    return Number.isSafeInteger(v) && v >= 0 && v < 8640000000000000;
  if (key === "year") return typeof v === "string" && /^\d{0,4}$/.test(v);
  if (key === "greeting") return typeof v === "string" && v.length <= 80;
  if (key === "liveGreeting") return typeof v === "string" && v.length <= 80 && !/[\r\n]/.test(v);
  if (key === "pattern") return patterns.includes(v);
  if (key === "palette") return ["Mix", "Gold", "Mint", "Rose"].includes(v);
  return (
    Object.hasOwn(defaults, key) &&
    !["since", "paused"].includes(key) &&
    (typeof defaults[key] === "boolean"
      ? typeof v === "boolean"
      : Number.isInteger(v) && v >= 0 && v <= 100)
  );
}
export function change(old, c, now) {
  if (!c || c.revision !== old.revision) throw Error("Refresh event state");
  const state =
    old.settings.end && now >= old.settings.end
      ? initial()
      : structuredClone(old);
  const s = state.settings;
  state.revision = old.revision + 1;
  state.shots = state.shots.filter((x) => x.at > (s.paused || now) - 6000);
  switch (c.type) {
    case "day":
    case "reset": {
      const clean = initial();
      if (c.type === "day") clean.settings.skyUntil = vietnamSky(now).next;
      return { ...clean, revision: state.revision };
    }
    case "set":
      if (
        !c.patch ||
        typeof c.patch !== "object" ||
        Array.isArray(c.patch) ||
        !Object.entries(c.patch).every(([k, v]) => valid(k, v))
      )
        throw Error("Invalid setting");
      if (c.patch.target && c.patch.target <= now)
        throw Error("Schedule must be in the future");
      if (c.patch.target) {
        state.shots = [];
        s.paused = 0;
      }
      if (c.patch.auto && !s.auto) s.since = now + 600;
      Object.assign(s, c.patch);
      if (c.patch.target) delete s.skyUntil;
      else if (Object.hasOwn(c.patch, "night")) s.skyUntil = vietnamSky(now).next;
      if (s.end && s.end <= Math.max(now, s.target))
        throw Error("Check end time");
      break;
    case "stop":
      Object.assign(s, { auto: false, target: 0, paused: 0, liveGreeting: "" });
      state.shots = [];
      break;
    case "pause":
      s.paused ||= now;
      break;
    case "resume":
      if (s.paused) {
        const dt = now - s.paused;
        for (const shot of state.shots) shot.at += dt;
        s.since += dt;
        if (s.target) s.target += dt;
        s.paused = 0;
      }
      break;
    case "fire": {
      if (s.target > now) throw Error("Chờ đếm ngược kết thúc để bắn pháo hoa.");
      if (
        s.paused ||
        ![-1, 0, 1, 2].includes(c.side) ||
        !patterns.concat("Finale").includes(c.pattern)
      )
        throw Error("Invalid launch");
      const count = c.pattern === "Finale" ? 14 : 1;
      if (state.shots.length > 65) throw Error("Too many launches");
      for (let i = 0; i < count; i++)
        for (const side of c.side === 2 ? [-1, 0, 1] : [c.side])
          state.shots.push({
            at: now + 600 + i * 410,
            side,
            tier: side && i % 2 ? 1 : 0,
            pattern: count === 1 ? c.pattern : patterns[i % 8],
            seed: (now + i * 37 + side) >>> 0,
          });
      break;
    }
    default:
      throw Error("Invalid command");
  }
  return state;
}
export class Festival {
  constructor(ctx) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS history (rev INTEGER PRIMARY KEY, actor TEXT, at INTEGER, action TEXT, snapshot TEXT)",
    );
    this.state =
      JSON.parse(
        this.sql
          .exec("SELECT snapshot FROM history ORDER BY rev DESC LIMIT 1")
          .toArray()[0]?.snapshot || "null",
      ) || initial();
  }
  message() {
    return JSON.stringify({ now: Date.now(), state: this.state });
  }
  async fetch(req) {
    if (req.method === "GET") {
      if (new URL(req.url).pathname === "/snapshot")
        return Response.json({ now: Date.now(), state: this.state });
      const [client, server] = Object.values(new globalThis.WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.send(this.message());
      return new Response(null, { status: 101, webSocket: client });
    }
    const { actor, command } = await req.json(),
      now = Date.now();
    if (
      this.sql
        .exec(
          "SELECT count(*) AS n FROM history WHERE rev > ? AND at > ?",
          this.state.revision - 10,
          now - 2000,
        )
        .one().n >= 10
    )
      return Response.json({ error: "Slow down" });
    let next;
    try {
      next = change(this.state, command, now);
    } catch (e) {
      return Response.json({ error: e.message });
    }
    this.sql.exec(
      "INSERT INTO history VALUES (?,?,?,?,?)",
      next.revision,
      actor,
      now,
      command.type,
      JSON.stringify(next),
    );
    this.state = next;
    const msg = this.message();
    for (const ws of this.ctx.getWebSockets())
      try {
        ws.send(msg);
      } catch {}
    return Response.json({ ok: true, now, state: next });
  }
  webSocketMessage(ws, msg) {
    if (msg === "sync") ws.send(this.message());
    else ws.close(1008, "Read only");
  }
  webSocketClose(ws, code) {
    ws.close(code === 1000 ? 1000 : 1001);
  }
}
