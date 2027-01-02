import { initial, program, patterns } from "./program.mjs?v=vn-sky-1";
import { display } from "./display.js?v=vn-sky-1";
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
    banner = el(stage, "div"),
    panel = el(stage, "section");
  title.className = "festival-title";
  banner.className = "festival-greeting";
  banner.dir = "auto";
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
  let feedback, received = 0, pending, last = 0;
  function report(message) {
    status.textContent = message;
    if (feedback) feedback.textContent = message;
  }
  function refresh() {
    if (pending) return pending;
    const started = Date.now();
    pending = ctx.festivalApi("festivalState", {}, true)
      .then((msg) => receive(msg, started))
      .finally(() => { pending = null; });
    return pending;
  }
  const hint = "Tự hiện với mọi người · Xóa hết để ẩn";
  let queue = Promise.resolve(), editor, delivery, draft, greetingTimer, editing = 0;
  function cancelDraft() {
    clearTimeout(greetingTimer);
    editing++;
    draft = undefined;
    if (delivery) delivery.textContent = hint;
  }
  function send(type, data = {}, version) {
    if (type === "stop" || type === "reset" || type === "day") cancelDraft();
    // Live edits and show controls must use successive server revisions.
    queue = queue.then(() => transmit(type, data, version));
    return queue;
  }
  async function transmit(type, data, version) {
    try {
      if (life.aborted) return;
      if (!received || (ws?.readyState !== 1 && Date.now() - received > 2000)) await refresh();
      if (life.aborted || (version !== undefined && version !== editing)) return;
      const started = Date.now();
      const result = await ctx.festivalApi(
        "festivalControl",
        { command: { type, revision: state.revision, ...data } },
        true,
      );
      if (result.state) receive(result, started);
      else await refresh();
      if (version !== undefined) return true;
      if (feedback) feedback.textContent = data.patch?.target
        ? ctx.motion()
          ? "Đã đặt lịch. Pháo hoa sẽ bắn khi đếm xong."
          : "Đã đặt lịch. Máy này sẽ hiển thị pháo hoa tĩnh."
        : "Đã cập nhật";
    } catch (e) {
      report(e.message);
      sync();
      return false;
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
    const label = el(panel, "label", "Lời chúc trực tiếp");
    label.className = "festival-composer";
    editor = el(label, "input");
    editor.type = "text";
    editor.maxLength = 80;
    editor.autocomplete = "off";
    editor.placeholder = "Nhập để hiện trên bản đồ…";
    delivery = el(panel, "small", hint);
    let nextSend = 0;
    function edit(event) {
      clearTimeout(greetingTimer);
      const version = ++editing;
      draft = editor.value.trim();
      invalidate();
      delivery.textContent = "Đang cập nhật…";
      if (event.isComposing) return;
      // Coalesce rapid typing without waiting for the admin to stop typing.
      greetingTimer = setTimeout(async () => {
        nextSend = Date.now() + 350;
        const ok = await send("set", { patch: { liveGreeting: draft } }, version);
        if (life.aborted || version !== editing) return;
        draft = undefined;
        invalidate();
        delivery.textContent = ok
          ? hint
          : "Chưa cập nhật được. Hãy thử nhập lại.";
      }, Math.max(0, nextSend - Date.now()));
    }
    editor.oninput = edit;
    editor.oncompositionend = edit;
    section("Presets");
    const reset = (type) => {
      if (confirm("Kết thúc sự kiện cho tất cả tài khoản?")) send(type);
    };
    btn("Normal Day", () => reset("day"));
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
      greeting = input("Lời chúc lúc 0", "text"),
      year = input("Năm", "text");
    greeting.placeholder = "HAPPY NEW YEAR!";
    year.maxLength = 4;
    greeting.maxLength = 80;
    year.inputMode = "numeric";
    feedback = el(panel, "small");
    feedback.setAttribute("role", "status");
    const localTime = (field) => Date.parse(field.value + "+07:00");
    async function schedule(at) {
      if (!received || Date.now() - received > 30000) {
        try {
          await refresh();
        } catch (e) {
          return report(e.message);
        }
      }
      if (at === undefined) at = Date.now() + offset + 60000;
      const until = end.value ? localTime(end) : 0;
      if (end.value && !(until > at))
        return report("Giờ kết thúc phải sau giờ bắn.");
      if (!/^\d{0,4}$/.test(year.value)) return report("Năm chỉ gồm chữ số.");
      if (!(at > Date.now() + offset))
        return report("Chọn giờ bắn trong tương lai (UTC+7).");
      report("Đang gửi lịch…");
      set({
        target: at,
        end: until,
        year: year.value || String(new Date(at + 25200000).getUTCFullYear()),
        greeting: greeting.value || "HAPPY NEW YEAR!",
        auto: false,
        night: false,
      });
    }
    btn("Schedule", () => schedule(localTime(target)));
    btn("Start 60s", () => schedule());
    btn("End / Reset", () => reset("reset"));
    btn("Emergency Stop", () => send("reset"));
  }
  function sync() {
    if (ws?.readyState === 1) {
      ping = Date.now();
      ws.send("sync");
    }
  }
  function receive(msg, started) {
    if (life.aborted || msg.state.revision < state.revision) return;
    const now = Date.now();
    received = now;
    state = msg.state;
    last = 0;
    offset = msg.now - now + (started ? Math.round((now - started) / 2) : 0);
    const effective = program(state, msg.now).s;
    for (const [key, input] of Object.entries(controls)) {
      if (input.type === "checkbox") input.checked = effective[key];
      else input.value = effective[key];
    }
    invalidate();
  }
  function connect() {
    if (life.aborted) return;
    try {
      ws = new WebSocket(
        location.origin.replace(/^http/, "ws") + "/api/festival",
      );
    } catch {
      return; // The authenticated HTTP poll remains available.
    }
    ws.onopen = sync;
    ws.onmessage = (e) => {
      receive(JSON.parse(e.data), ping);
      ping = 0;
      delay = 1000;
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
  const fallback = setInterval(() => {
    if (document.hidden || life.aborted) return;
    if (ws?.readyState !== 1 || !received || Date.now() - received > 30000)
      refresh().catch(() => { status.textContent = "Offline"; });
  }, 4000);
  // A still map has no continuous draw loop. Wake at server cue boundaries
  // even if the admin sends no further messages after scheduling the show.
  let wake;
  function scheduleWake(now, frame) {
    clearTimeout(wake);
    wake = undefined;
    if (ctx.motion()) return;
    const {target, end, paused, auto, since} = frame.s;
    let next = Math.min(frame.nextSky, end || Infinity);
    if (!paused) {
      if (target > now) next = Math.min(next, target - (Math.ceil((target - now) / 1000) - 1) * 1000);
      else if (target && now < target + 30000) next = Math.min(next, target + 30000);
      if (auto && !target) {
        for (const delta of [0, 180, 335]) if (since + delta > now) next = Math.min(next, since + delta);
      }
      for (const shot of state.shots) {
        if (shot.at > now) next = Math.min(next, shot.at);
        else if (shot.at + 6000 > now) next = Math.min(next, shot.at + 6000);
      }
    }
    if (Number.isFinite(next)) wake = setTimeout(invalidate, Math.min(2147483647, Math.max(1, next - now)));
  }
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
    cancelDraft();
    clearInterval(timer);
    clearInterval(fallback);
    clearTimeout(wake);
    clearTimeout(retry);
    ws?.close();
    title.remove();
    banner.remove();
    panel.remove();
  });

  return () => {
    const now = Date.now() + offset,
      frame = program(state, now);
    if (wake !== undefined || !ctx.motion()) scheduleWake(now, frame);
    if (now - last > 1000 && received && Date.now() - received < 30000) {
      last = now;
      const s = frame.s;
      if (controls.night) controls.night.checked = s.night;
      status.textContent =
        (ws?.readyState === 1 ? "● Live · " : "HTTP · ") +
        (s.paused ? "Paused" : s.auto ? "Auto" : s.night ? "Night" : "Day") +
        (s.target > frame.time
          ? " · " + Math.ceil((s.target - frame.time) / 1000) + "s"
          : "");
    }
    const counting = frame.s.target > frame.time;
    for (const button of launches) {
      if (button.disabled !== counting) button.disabled = counting;
    }
    const greeting = draft ?? (frame.s.liveGreeting || "");
    if (editor && draft === undefined && editor.value.trim() !== greeting) editor.value = greeting;
    if (banner.textContent !== greeting) banner.textContent = greeting;
    const heading = counting || !greeting ? frame.title : "";
    if (title.textContent !== heading) title.textContent = heading;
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
