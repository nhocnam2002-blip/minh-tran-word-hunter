import test from "node:test";
import assert from "node:assert/strict";
import { initial, program } from "../public/reasy-world/program.mjs";
import { change } from "../festival.mjs";
const start = Date.parse("2027-01-02T10:00:00+07:00");
const dusk = Date.parse("2027-01-02T19:40:00+07:00");
const dawn = Date.parse("2027-01-03T06:00:00+07:00");
test("Vietnam sky switches daily on the exact second, independently of device time zone and fireworks", () => {
  for (const [now, night, next] of [
    [dusk - 1, false, dusk], [dusk, true, dawn],
    [Date.parse("2027-01-03T00:00:00+07:00"), true, dawn],
    [dawn - 1, true, dawn], [dawn, false, dusk + 86400000],
    [dusk + 86400000, true, dawn + 86400000]
  ]) {
    const frame = program(initial(), now);
    assert.equal(frame.s.night, night);
    assert.equal(frame.nextSky, next);
    assert.deepEqual(frame.shots, []);
    assert.equal(frame.title, "");
  }
});
test("manual sky is temporary, scheduled shows take precedence and reset restores local time", () => {
  const day = change(initial(), {revision:0, type:"day"}, dusk + 1);
  assert.equal(program(day, dusk + 2000).s.night, false);
  assert.equal(program(day, dusk + 86400000).s.night, true);
  const night = set({night:true});
  assert.equal(program(night,start+5).s.night,true);
  assert.equal(program(night,dawn).s.night,false);
  const paused = change(initial(), {revision:0,type:"pause"}, dusk - 1000);
  assert.equal(program(paused,dusk).s.night,true);
  const timed = set({target:dusk - 1000, end:dusk + 20000, night:false});
  assert.equal(program(timed,dusk - 2000).s.night,true);
  assert.equal(program(timed,dusk + 20000).s.night,true);
  assert.equal(program(timed,dawn).s.night,false);
  assert.equal(program(change(day,{revision:1,type:"reset"},dusk+2),dusk+3).s.night,true);
  assert.throws(()=>set({skyUntil:dawn}));
});
const set = (patch) =>
  change(initial(), { revision: 0, type: "set", patch }, start);
test("live greetings never launch, delay or restart the show", () => {
  const target = start + 60000;
  const liveGreeting = "Chúc cả lớp năm mới vui vẻ! 🎉";
  const scheduled = set({ target, end: target + 90000 });
  const live = change(scheduled, { type:"set", revision:1, patch:{liveGreeting} }, start + 1000);
  for (const now of [target - 1, target, target + 31000]) {
    const frame = program(live, now);
    assert.equal(frame.s.liveGreeting, liveGreeting);
    assert.deepEqual(frame.shots, program(scheduled, now).shots);
  }
  assert.equal(program(live, target - 1).title, "1");
  assert.equal(program(live, target + 90000).s.liveGreeting, "");
  for (const type of ["stop", "reset"]) {
    assert.equal(change(live, { type, revision:2 }, target).settings.liveGreeting, "");
  }
  assert.equal(program(set({ liveGreeting }), start).shots.length, 0);
  for (const bad of [null, 22, "x".repeat(81), "a\nb"]) {
    assert.throws(() => set({ liveGreeting:bad }));
  }
});
test("Battlefields cue is deterministic and expires for late joins", () => {
  const state = change(
    initial(),
    { revision: 0, type: "fire", side: 0, pattern: "Willow" },
    start,
  );
  assert.equal(program(state, start).shots.length, 0);
  const frame = program(state, start + 800);
  assert.equal(frame.shots[0].side, 0);
  assert.deepEqual(
    frame,
    program(JSON.parse(JSON.stringify(state)), start + 800),
  );
  assert.equal(program(state, start + 7000).shots.length, 0);
});
test("schedule runs without admin and returns to day at expiry", () => {
  const target = start + 700000,
    end = target + 120000;
  const state = set({ target, end, year: "2027" });
  assert.equal(program(state, start).s.night, false);
  assert.equal(program(state, target - 599999).s.night, true);
  assert.equal(program(state, target - 150000).shots.length, 0);
  assert.equal(program(state, target - 100).title, "1");
  assert.equal(program(state, target).title, "HAPPY NEW YEAR! 2027");
  assert.deepEqual(
    new Set(program(state, target).shots.map((x) => x.side)),
    new Set([-1, 0, 1]),
  );
  assert.equal(program(state, end).s.night, false);
  assert.equal(program(state, end).shots.length, 0);
});
test("pause, resume, stop, stale command and invalid inputs", () => {
  const state = set({ auto: true });
  const paused = change(state, { revision: 1, type: "pause" }, start + 800);
  const resumed = change(
    paused,
    { revision: 2, type: "resume" },
    start + 10000,
  );
  assert.equal(program(resumed, start + 10000).shots[0].at, start + 9800);
  assert.equal(
    change(resumed, { revision: 3, type: "stop" }, start + 11000).settings.auto,
    false,
  );
  assert.throws(() => change(resumed, { revision: 2, type: "reset" }, start));
  for (const patch of [
    { volume: 101 },
    { paused: 2 },
    { pattern: "bad" },
    { night: 1 },
    { end: start - 1 },
    { size: -1 },
  ])
    assert.throws(() => set(patch));
});

test("Festival Night alternates large shells with low bursts on both shores", () => {
  const state = set({ auto: true, night: true });
  for (let ms = 2000; ms < 12000; ms += 125) {
    const { shots } = program(state, start + 600 + ms);
    const active = shots.filter((shot) => start + 600 + ms - shot.at < 2000);
    assert.deepEqual(
      new Set(active.map((shot) => shot.side)),
      new Set([-1, 0, 1]),
    );
    assert.ok(active.some((shot) => shot.tier === 1));
  }
});
test("Grand Finale queues 42 distinct cues and reset cancels all pending shots", () => {
  const state = change(
    initial(),
    { revision: 0, type: "fire", side: 2, pattern: "Finale" },
    start,
  );
  assert.equal(new Set(state.shots.map((s) => s.at + "-" + s.seed)).size, 42);
  const stopped = change(state, { revision: 1, type: "reset" }, start + 1000);
  assert.equal(program(stopped, start + 3000).shots.length, 0);
});

test("Start 60s stays silent through the last millisecond and launches at zero", () => {
  const target = start + 60000;
  const state = set({ target, auto: true });
  for (let remaining = 60000; remaining > 0; remaining -= 125) {
    assert.equal(program(state, target - remaining).shots.length, 0);
  }
  assert.equal(program(state, target - 1).title, "1");
  assert.equal(program(state, target - 1).shots.length, 0);
  const first = program(state, target).shots;
  assert.equal(first.length, 3);
  assert.ok(first.every((shot) => shot.at === target));
  assert.ok(program(state, target + 31000).shots.some((shot) => shot.at >= target + 30000));
  assert.throws(() => change(state, { revision: 1, type: "fire", side: 0, pattern: "Peony" }, target - 1));
});

test("scheduling cancels a queued finale, including shots due after zero", () => {
  const queued = change(initial(), { type: "fire", revision: 0, side: 2, pattern: "Finale" }, start);
  const scheduled = change(queued, { type: "set", revision: 1, patch: { target: start + 3000 } }, start + 700);
  assert.deepEqual(scheduled.shots, []);
  assert.deepEqual(program(scheduled, start + 2999).shots, []);
  assert.equal(program(scheduled, start + 3000).shots.length, 3);
});

test("a fresh countdown releases an earlier pause and displays the full schedule", () => {
  const paused = change(initial(), { type: "pause", revision: 0 }, start);
  const target = start + 125000;
  const scheduled = change(paused, { type: "set", revision: 1, patch: { target } }, start + 5000);
  assert.equal(program(scheduled, target - 120000).title, "00:02:00");
  assert.equal(program(scheduled, target - 60000).title, "60");
  assert.equal(program(scheduled, target - 1).shots.length, 0);
  assert.equal(program(scheduled, target).shots.length, 3);
  assert.equal(program(initial(), start).title, "");
});

test("admin stop or reset cancels the countdown even on a late viewer", () => {
  const target = start + 60000;
  for (const type of ["stop", "reset"]) {
    const state = change(set({ target }), { type, revision: 1 }, target - 1);
    for (const time of [target, target + 1800, target + 31000]) {
      const frame = program(state, time);
      assert.equal(frame.title, "");
      assert.deepEqual(frame.shots, []);
    }
  }
});
