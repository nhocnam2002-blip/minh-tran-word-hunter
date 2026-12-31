import { initial, program, patterns } from "./program.mjs";
import { display } from "./display.js";
import { audio } from "./sound.js";
export function festival(opts) {
  const { ctx, stage, tool, life, invalidate } = opts;
  let state = initial(),
    offset = 0,
    ws,
    retry,
    delay = 1000,
    ping = 0;
  const sound = audio(life);
  let render;
  function el(parent, tag, text = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  const title = el(stage, "div"),
    panel = el(stage, "section");
  title.className = "festival-title";
  panel.className = "festival-panel";
  panel.hidden = true;
  const speaker = tool("Bật âm thanh lễ hội", "🔇", async () => {
    await sound.enable();
    panel.hidden = !panel.hidden;
    updateSpeaker();
  });
  const close = el(panel, "button", "×");
  close.style.float = "right";
  close.onclick = () => (panel.hidden = true);
  el(
    panel,
    "strong",
    ctx.admin ? "World Map Event Control" : "Âm thanh lễ hội",
  );
  const status = el(panel, "small", "Connecting…");
  const personal = el(panel, "label", "Âm lượng cá nhân");
  const volume = el(personal, "input");
  volume.type = "range";
  volume.value = sound.volume * 100;
  volume.oninput = () => {
    sound.enable();
    sound.volume = volume.value / 100;
    updateSpeaker();
    invalidate();
  };
  const mute = el(panel, "button", "");
  let restore = sound.volume || 0.35;
  function updateSpeaker() {
    mute.textContent = sound.volume ? "Tắt tiếng" : "Bật tiếng";
    speaker.textContent = sound.volume ? "🔊" : "🔇";
  }
  mute.textContent = sound.volume ? "Tắt tiếng" : "Bật tiếng";
  mute.onclick = () => {
    if (sound.volume) restore = sound.volume;
    volume.value = sound.volume ? 0 : restore * 100;
    volume.oninput();
  };
  const controls = {}, launches = [];
  async function send(type, data = {}) {
    if (ws?.readyState !== 1) {
      status.textContent = "Offline";
      return;
    }
    try {
      await ctx.festivalApi(
        "festivalControl",
        { command: { type, revision: state.revision, ...data } },
        true,
      );
    } catch (e) {
      status.textContent = e.message;
      sync();
    }
  }
  const set = (patch) => send("set", { patch });
  if (ctx.admin) {
    tool("World Map Event Control", "🎆", () => {
      panel.hidden = !panel.hidden;
      sound.enable().then(updateSpeaker);
    });
    function btn(text, fn) {
      const button = el(panel, "button", text);
      button.onclick = fn;
      return button;
    }
    function section(t) {
      el(panel, "h4", t);
    }
    function fields(keys) {
      for (const key of keys.split(" ")) {
        const label = el(panel, "label", key);
        const options =
          key === "pattern"
            ? patterns
            : key === "palette"
              ? ["Mix", "Gold", "Mint", "Rose"]
              : null;
        const input = (controls[key] = el(label, options ? "select" : "input"));
        if (options)
          for (const value of options) input.add(new Option(value, value));
        else
          input.type =
            typeof state.settings[key] === "boolean" ? "checkbox" : "range";
        input.onchange = () =>
          set({
            [key]: options
              ? input.value
              : input.type === "checkbox"
                ? input.checked
                : +input.value,
          });
      }
    }
    section("Presets");
    const reset = () => {
      if (confirm("Kết thúc sự kiện cho tất cả tài khoản?")) send("reset");
    };
    btn("Normal Day", reset);
    btn("Peaceful Night", () =>
      set({ night: true, end: 0, auto: false, target: 0 }),
    );
    btn("Festival Night", () =>
      set({ night: true, end: 0, auto: true, frequency: 45, target: 0 }),
    );
    btn("Celebration", () =>
      set({ night: true, end: 0, auto: true, frequency: 90, target: 0 }),
    );
    section("Manual launch");
    for (const [name, side, pattern] of [
      ["Left", -1],
      ["Right", 1],
      ["Battlefields", 0],
      ["All", 2],
      ["Willow", 0, "Willow"],
      ["Heart", 0, "Heart"],
      ["Fountain", 0, "Fountain"],
      ["Triple", 0, "Fan"],
      ["Grand Finale", 2, "Finale"],
    ])
      launches.push(btn(name, () =>
        send("fire", { side, pattern: pattern || state.settings.pattern }),
      ));
    section("Fireworks");
    fields("auto frequency density size palette pattern");
    for (const type of ["pause", "resume", "stop"]) btn(type, () => send(type));
    section("Environment");
    fields("night brightness stars moon lights shore meteor");
    section("Festival sound");
    fields("sound volume launch boom sparks spatial echo");
    btn("Test sound", async () => {
      await sound.enable();
      sound.play(state.settings, Date.now(), "boom", 0, 0, 1, 1, true);
    });
    section("Countdown · UTC+7");
    function input(text, type) {
      const i = el(el(panel, "label", text), "input");
      i.type = type;
      return i;
    }
    const target = input("Giao thừa", "datetime-local"),
      end = input("Kết thúc", "datetime-local"),
      greeting = input("Lời chúc", "text"),
      year = input("Năm", "text");
    greeting.placeholder = "HAPPY NEW YEAR!";
    year.maxLength = 4;
    function schedule(at) {
      if (!(at > Date.now() + offset))
        return (status.textContent = "Chọn thời gian trong tương lai");
      set({
        target: at,
        end: end.value ? Date.parse(end.value + ":00+07:00") : 0,
        year: year.value || String(new Date(at + 25200000).getUTCFullYear()),
        greeting: greeting.value || "HAPPY NEW YEAR!",
        auto: false,
        night: false,
      });
    }
    btn("Schedule", () => schedule(Date.parse(target.value + ":00+07:00")));
    btn("Start 60s", () => schedule(Date.now() + offset + 60000));
    btn("End / Reset", reset);
    btn("Emergency Stop", () => send("reset"));
  }
  function sync() {
    if (ws?.readyState === 1) {
      ping = Date.now();
      ws.send("sync");
    }
  }
  function connect() {
    if (life.aborted) return;
    ws = new WebSocket(
      location.origin.replace(/^http/, "ws") + "/api/festival",
    );
    ws.onopen = sync;
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      state = msg.state;
      last = 0;
      delay = 1000;
      offset =
        msg.now - Date.now() + (ping ? Math.round((Date.now() - ping) / 2) : 0);
      ping = 0;
      const effective = program(state, msg.now).s;
      for (const [key, input] of Object.entries(controls)) {
        if (input.type === "checkbox") input.checked = effective[key];
        else input.value = effective[key];
      }
      invalidate();
    };
    ws.onclose = () => {
      status.textContent = "Offline";
      if (!life.aborted) {
        retry = setTimeout(connect, delay);
        delay = Math.min(30000, delay * 2);
      }
    };
  }
  connect();
  const timer = setInterval(() => {
    sync();
    invalidate();
  }, 20000);
  const countdown = setInterval(() => {
    if (!ctx.motion() && state.settings.target) invalidate();
  }, 500);
  document.addEventListener(
    "visibilitychange",
    () => {
      sound.level(state.settings, document.hidden);
      sync();
      invalidate();
    },
    { signal: life },
  );
  life.addEventListener("abort", () => {
    clearInterval(timer);
    clearInterval(countdown);
    clearTimeout(retry);
    ws?.close();
    title.remove();
    panel.remove();
  });
  let last = 0;
  return () => {
    const now = Date.now() + offset,
      frame = program(state, now);
    if (now - last > 1000 && ws.readyState === 1) {
      last = now;
      const s = frame.s;
      status.textContent =
        "● Live · " +
        (s.paused ? "Paused" : s.auto ? "Auto" : s.night ? "Night" : "Day") +
        (s.target > frame.time
          ? " · " + Math.ceil((s.target - frame.time) / 1000) + "s"
          : "");
    }
    const counting = frame.s.target > frame.time;
    for (const button of launches) {
      if (button.disabled !== counting) button.disabled = counting;
    }
    if (title.textContent !== frame.title) title.textContent = frame.title;
    speaker.hidden =
      !ctx.admin &&
      !frame.s.night &&
      !frame.s.auto &&
      !frame.shots.length &&
      panel.hidden;
    sound.level(
      frame.s,
      !ctx.motion() ||
        !!frame.s.paused ||
        counting ||
        document.hidden ||
        (!frame.shots.length && !ctx.admin),
    );
    if (!render && (frame.s.night || frame.shots.length))
      render = display(opts, sound);
    render?.(frame);
  };
}
