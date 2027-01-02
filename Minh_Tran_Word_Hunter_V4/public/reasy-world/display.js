import { ribbons } from "./trails.js";
import { lanterns } from "./lanterns.js";
import * as T from "../vendor/three/three.module.min.js";
const tau = Math.PI * 2,
  rand = (i) => {
    const n = Math.sin(i * 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
const colors = { Gold: 0xffba48, Mint: 0x60ffdc, Rose: 0xff527c };
export function display(
  {
    clock,
    controls,
    scene,
    world,
    camera,
    buildings,
    sun,
    rim,
    quality,
    ctx,
    stage,
  },
  audio,
) {
  const sea = [],
    clouds = [];
  world.traverse((o) => {
    if (o.material?.uniforms?.night) sea.push(o.material.uniforms);
    if (o.name === "clouds") clouds.push(o);
  });
  const illuminate = lanterns(world, buildings),
    streaks = ribbons(scene);
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  const base = [sun, hemi, rim].map((o) => [o, o.color.clone()]);
  const lamp = new T.PointLight(0xffad46, 0, 17);
  scene.add(lamp);
  const geo = new T.BufferGeometry(),
    capacity = 52000;
  const attr = (name, n) => {
    let a = new T.BufferAttribute(new Float32Array(capacity * n), n).setUsage(
      T.DynamicDrawUsage,
    );
    geo.setAttribute(name, a);
    return a;
  };
  const pos = attr("position", 3),
    col = attr("tint", 3),
    size = attr("radius", 1);
  const points = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec3 tint;attribute float radius;varying vec3 c;varying float moon;
 void main(){c=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);moon=step(radius,0.);gl_PointSize=abs(radius);}`,
      fragmentShader: `varying vec3 c;varying float moon;void main(){
 vec2 q=(gl_PointCoord-.5)*2.;float d=length(q);
 if(moon>.5){
 float craters=sin(12.*q.y+cos(16.*q.x))+cos(14.*q.x+sin(q.y*22.));
 float grey=.83+.09*craters+.11*q.x;
 gl_FragColor=vec4(c*grey,1.-smoothstep(.92,1.,d)); return;
 }
 gl_FragColor=vec4(c,exp(-5.*d)*.52+1.-smoothstep(.04,.24,d));}`,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 100;
  scene.add(points);
  const depth = new T.Vector3(),
    v = new T.Vector3(),
    p = v.clone(),
    anchor = v.clone(),
    right = v.clone(),
    up = v.clone(),
    color = new T.Color();
  let n = 0,
    scale = 1,
    night = 0,
    last;
  function dot(x, y, z, r, hex, a) {
    if (n >= capacity || a <= 0) return;
    color.setHex(hex).convertLinearToSRGB();
    pos.setXYZ(n, x, y, z);
    col.setXYZ(n, color.r * a, color.g * a, color.b * a);
    size.setX(n++, r < 0 ? r * scale : Math.max(1, r * scale));
  }
  function shell(shot, time, s, count, silent = false) {
    const { side, seed, pattern } = shot,
      age = (time - shot.at) / 1000;
    const fountain = pattern === "Fountain",
      willow = pattern === "Willow";
    const small = shot.tier === 1;
    const hex =
      colors[s.palette] ||
      (small
        ? side === 1
          ? 0xffaa43
          : 0xff418a
        : side === 0
          ? 0xff4921
          : side < 0
            ? 0xff9721
            : 0x3cffae);
    buildings.get("battlefield").getWorldPosition(anchor);
    anchor.y = 0.55;
    if (side) {
      const span = camera.right / camera.zoom;
      anchor.addScaledVector(
        right,
        side *
          span *
          (small ? 0.87 + 0.035 * rand(seed) : 0.649 + 0.078 * rand(seed)),
      );
      // Portrait overview has little sea at the sides. Launch off the far shore.
      if (span < 31)
        anchor.addScaledVector(
          v.set(up.x, 0, up.z).normalize(),
          (31 - span) * 1.15,
        );
      anchor.y = -0.6;
    }
    const projected = p.copy(anchor).project(camera);
    const pan = projected.x,
      room =
        (((small
          ? 0.2 + 0.1 * rand(seed)
          : side
            ? 0.53 + 0.06 * rand(seed)
            : 0.69) -
          projected.y) *
          camera.top) /
        camera.zoom;
    const height = Math.min(36, Math.max(7, room / Math.max(0.35, up.y)));
    const t = age - 1.12,
      delay = 0.08 / camera.zoom;
    const strength = t >= 0 ? Math.exp(-1.12 * t) * 2.4 : 0.17 * age;
    for (const u of sea) {
      const burst = u.bursts.value[side + 1];
      if (strength > burst.w) {
        const hue = color.setHex(hex);
        burst.set(hue.r, hue.g, hue.b, strength);
        u.origins.value[side + 1].set(pan, projected.y);
      }
    }
    if (!silent) {
      const id = shot.at + "-" + seed;
      audio.play(s, id + "l", "launch", age, pan, camera.zoom, seed);
      if (!fountain)
        audio.play(s, id + "b", "boom", t - delay, pan, camera.zoom, seed);
      audio.play(s, id + "s", "sparks", age - (fountain ? 0.15 : 1.33), pan, camera.zoom, seed);
    }
    if (!side)
      lamp.intensity = Math.max(
        lamp.intensity,
        90 * Math.exp(-age * 3),
        t >= 0 ? 150 * Math.exp(-t * 4) : 0,
      );
    if (age < 1.6 || fountain)
      for (let i = 0; i < 80; i++) {
        const f = (age * 1.5 + rand(seed + i)) % 1,
          r = f * (fountain ? 4 : 1.3);
        dot(
          anchor.x + r * Math.cos(i),
          anchor.y + f * (1 - f) * (fountain ? 21 : 7),
          anchor.z + r * Math.sin(i),
          6,
          0xffbc44,
          (1 - f) * Math.min(1, (fountain ? 5 : 1.6) - age),
        );
      }
    if (fountain) return;
    const fan =
      pattern === "Fan" ? 1 + 2 * Math.round(s.density * 0.03) : side ? 1 : 3;
    for (let j = 0; j < fan; j++) {
      const dx = (j - (fan - 1) / 2) * 2.65;
      for (let i = 0; i < 96; i++) {
        const u = (age - i * 0.009) / 1.12;
        if (u < 0 || u > 1) continue;
        v.copy(anchor).addScaledVector(right, dx * u * u);
        dot(
          v.x,
          v.y + height * u * (1.67 - 0.67 * u),
          v.z,
          i ? 10 : 28,
          0xffca68,
          1.8 - i / 64,
        );
      }
      if (t < 0 || t > 4.6 || (pattern !== "Fan" && j !== Math.floor(fan / 2)))
        continue;
      v.copy(anchor).addScaledVector(right, dx);
      v.y += height;
      dot(v.x, v.y, v.z, 215, hex, 0.58 * Math.exp(-2 * t));
      dot(v.x, v.y, v.z, 85, 0xffeaae, 2 * Math.exp(-2.6 * t));
      const radius =
        (small ? 4.8 : side ? 10.4 : 8) *
        (0.6 + s.size * 0.008) *
        (fan > 3 ? 0.6 : 1);
      for (let i = 0; i < count; i++) {
        const k = seed + i,
          a =
            tau *
            (pattern === "Palm"
              ? Math.floor(i % 9) / 9 + 0.013 * rand(k)
              : (i * 0.61803399 + rand(seed) + 0.007 * rand(k)) % 1);
        const z = (rand(k + 1000) * 2 - 1) * 0.94,
          m = Math.sqrt(1 - z * z);
        let x = Math.cos(a) * m,
          y = Math.sin(a) * m,
          d = z;
        if (pattern === "Ring" || pattern === "Heart") {
          x = Math.cos(a);
          y = Math.sin(a);
          d = 0;
          if (pattern === "Heart") {
            x = Math.sin(a) ** 3;
            y =
              (13 * Math.cos(a) -
                5 * Math.cos(2 * a) -
                2 * Math.cos(3 * a) -
                Math.cos(4 * a)) /
              16;
          }
        }
        const life = (willow ? 3.4 : 1.55) + rand(k + 48);
        const elapsed = t - (pattern === "Double" && i % 2 ? 0.52 : 0);
        const distance =
          radius * (pattern === "Peony" ? 0.46 + 0.54 * rand(k + 9) : 1);
        const shade = willow
          ? 0xffb043
          : i % 5
            ? hex
            : side === 0
              ? 0xffb72c
              : 0xffdfb2;
        if (elapsed < 0 || elapsed > life) continue;
        streaks.add(
          v,
          elapsed,
          x * distance,
          y * distance,
          d * distance,
          willow ? 1.7 : 1.08,
          shade,
          (1 - elapsed / life) * 1.28,
        );
        const length = willow ? 12 : 7;
        const trail = Math.min(t, 0.97);
        for (let l = 0; l < length; l++) {
          const f =
            t -
            (trail * l) / (length - 1) -
            (pattern === "Double" && i % 2 ? 0.52 : 0);
          if (f < 0 || t > life) continue;
          const r =
            radius *
            (1 - Math.exp(-2.05 * f)) *
            (pattern === "Peony" ? 0.45 + 0.55 * rand(k + 9) : 1);
          p.copy(v)
            .addScaledVector(right, x * r)
            .addScaledVector(up, y * r - 1.62 * f * f);
          p.addScaledVector(depth, d * r);
          const sparkle =
            pattern === "Glitter" ? rand(i + Math.floor(t * 18)) : 1;
          dot(
            p.x,
            p.y,
            p.z,
            l ? 7 : 14,
            willow ? 0xffbb44 : i % 5 ? hex : side === 0 ? 0xffb72c : 0xffdfb2,
            1.46 *
              sparkle *
              (1 - t / life) *
              (1 - l / length) *
              (l % 7 === 0 ? 1.5 : 1),
          );
        }
      }
    }
  }
  return ({ s, shots, time }) => {
    const now = performance.now(),
      dt = last === undefined ? null : (now - last) / 1000;
    last = now;
    const motion = ctx.motion() && !s.paused;
    if (!night && !s.night && !shots.length && !points.visible) return;
    // Enter the map with the right sky already visible. Fade only subsequent changes.
    night = motion && dt !== null
      ? T.MathUtils.clamp(+s.night, night - dt / 6, night + dt / 6)
      : +s.night;
    controls.frameFestival(night);
    points.visible = !!(night || shots.length);
    lamp.intensity = 0;
    buildings.get("battlefield").getWorldPosition(lamp.position);
    lamp.position.y = 4;
    for (const u of sea) {
      u.night.value = night;
      u.shoreGlow.value = +s.shore;
      u.moonlight.value = +s.moon;
      for (const burst of u.bursts.value) burst.w = 0;
    }
    for (const cloud of clouds) cloud.visible = night === 0 && !shots.length;
    for (const [o, c] of base)
      o.color
        .copy(c)
        .lerp(
          color.setHex(
            o === sun
              ? 0x92baff
              : o === hemi
                ? 0x92b9ff
                : o === rim
                  ? 0x85bfff
                  : 0x8875b4,
          ),
          night,
        );
    if (!night) illuminate(0, 0, 1, dot);
    sun.intensity = 2.23 * (1 - night * 0.76);
    hemi.intensity = 1.73 * (1 - night * (0.82 - s.brightness * 0.006));
    if (!points.visible) return streaks.flush();
    depth.setFromMatrixColumn(camera.matrixWorld, 2);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    scale = Math.max(0.55, stage.querySelector("canvas").height / 850);
    n = 0;
    const sec = motion ? time * 0.001 : 0;
    if (night) {
      illuminate(
        s.lights ? night : 0,
        sec,
        camera.zoom,
        dot,
        scale,
        clock.value,
      );
      const sky = (x, y, r, c, a) => {
        v.set(x, y, 0).unproject(camera);
        dot(v.x, v.y, v.z, r, c, night * a);
      };
      if (s.stars && !controls.inspecting)
        for (let i = 0; i < 1750; i++)
          sky(
            2 * rand(i) - 1,
            0.62 + 0.38 * rand(i + 57),
            3 + rand(i + 2) * 6,
            0xcadfff,
            0.9 + 0.63 * Math.sin(sec * 2 + i),
          );
      if (s.moon && !controls.inspecting) {
        sky(0.47, 0.84, 178, 0xffdd9a, 0.29);
        sky(0.47, 0.84, -60, 0xffe1a6, 1.12);
      }
      if (!controls.inspecting && s.meteor && motion && sec % 13 < 1)
        for (let i = 0; i < 32; i++)
          sky(
            -0.8 + ((sec % 13) - i * 0.005) * 0.63,
            0.99 - ((sec % 13) - i * 0.005) * 0.24,
            6,
            0xffefd8,
            1 - i / 32,
          );
    }
    if (!motion && !s.paused && shots.length) {
      // Use the same 3D renderer for a silent still. Keep one stable bloom per
      // active launch site, even as scheduled volleys change seeds and shapes.
      const sites = new Set();
      for (const {side, pattern} of shots) {
        if (sites.has(side)) continue;
        sites.add(side);
        const shape = s.target && time < s.target + 30000 ? "Chrysanthemum" : pattern;
        shell({side, seed:91 + side, pattern:shape, at:0}, 1800, s, 84, true);
      }
    } else if (motion)
      for (const shot of shots
        .filter((x) => time - x.at < 5700)
        .sort((a, b) => b.at - a.at))
        shell(
          shot,
          time,
          s,
          Math.round(
            { low: 84, medium: 124, high: 160 }[quality()] *
              (0.55 + s.density * 0.009) *
              (shot.tier ? 0.55 : 1),
          ),
        );
    streaks.flush();
    geo.setDrawRange(0, n);
    for (const a of [pos, col, size]) {
      a.clearUpdateRanges();
      if (n) a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  };
}
