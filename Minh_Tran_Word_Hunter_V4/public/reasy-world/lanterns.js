import * as T from "../vendor/three/three.module.min.js";
// Sample a spiral on each distinct canopy only once, then reuse its local
// coordinates with the trees' instance transforms. Ignore hedges and trunks.
function treeLights(world, bulbs, groups) {
  const palette = [0xff1738, 0xffab0a, 0x00ffd1, 0x578aff, 0xff39e2].map(
    (hex) => new T.Color(hex),
  );
  const ray = new T.Raycaster(),
    matrix = new T.Matrix4(),
    direction = new T.Vector3();
  world.traverse((batch) => {
    if (
      !batch.isInstancedMesh ||
      !/^trees\/(oak|pine|cherry|maple|apple|willow)\d+$/.test(batch.name)
    )
      return;
    const mesh = new T.Mesh(batch.geometry, batch.material);
    batch.geometry.computeBoundingBox();
    const h = batch.geometry.boundingBox.max.y,
      pine = batch.name.startsWith("trees/pine");
    const strand = [],
      count = pine ? 34 : 46;
    for (let i = 0; i < count; i++) {
      const k = i / (count - 1),
        angle = k * Math.PI * (pine ? 5.5 : 4.6);
      direction.set(Math.cos(angle), 0, Math.sin(angle));
      ray.ray.origin.copy(direction).multiplyScalar(4);
      ray.ray.origin.y = h * ((pine ? 0.32 : 0.47) + k * (pine ? 0.57 : 0.45));
      ray.ray.direction.copy(direction).negate();
      const hit = ray.intersectObject(mesh, false)[0];
      if (hit && hit.distance < 3.74)
        strand.push(hit.point.addScaledVector(direction, 0.055));
    }
    for (let i = 0; i < batch.count; i++) {
      matrix.fromArray(batch.userData.original, i * 16);
      groups.push({ batch, i, start: bulbs.length, count: strand.length });
      const origin = new T.Vector3().setFromMatrixPosition(matrix);
      const basis = new T.Matrix4().multiplyMatrices(batch.matrixWorld, matrix);
      strand.forEach((point, j) => {
        const p = point
          .clone()
          .applyMatrix4(matrix)
          .applyMatrix4(batch.matrixWorld);
        bulbs.push([
          p,
          17,
          palette[(i + j) % palette.length],
          point.y,
          origin.x + point.y * 0.56,
          origin.z,
          basis.elements[0],
          basis.elements[2],
        ]);
      });
    }
  });
}
// Collect fixtures once. Bulbs share one depth-tested draw call.
export function lanterns(world, buildings) {
  const materials = new Map(),
    bulbs = [],
    groups = [],
    halos = [],
    lamps = new Set(),
    matrix = new T.Matrix4();
  const add = (obj, x, y, z, r, a, group = bulbs) =>
    group.push([obj.localToWorld(new T.Vector3(x, y, z)), r, a]);
  // Light the interior rather than making the entire shell emissive.
  // The glass triangles share their vertices with the steel tube axes.
  // A single narrow luminous strip follows each joint, without filling panes.
  const trim = [];
  buildings.get("training-ground").traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.name !== "glass") return;
    const edge = new T.WireframeGeometry(mesh.geometry);
    const line = new T.LineSegments(
      edge,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { level: { value: 0 } },
        vertexShader: `void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.z+=.092;
        gl_Position=projectionMatrix*p;
      }`,
        fragmentShader: `uniform float level;void main(){gl_FragColor=vec4(.16,.84,1.,level);}`,
      }),
    );
    line.raycast = () => {};
    line.renderOrder = 5;
    line.visible = false;
    trim.push({ mesh, line });
  });
  for (const { mesh, line } of trim) mesh.add(line);
  const fixtures = [];
  function fixture(id, x, y, z, hex, power, reach) {
    const lamp = new T.PointLight(hex, 0, reach, 2);
    const building = buildings.get(id);
    lamp.position.copy(building.localToWorld(new T.Vector3(x, y, z)));
    world.parent.add(lamp);
    fixtures.push({ lamp, power });
  }
  fixture("training-ground", -1.9, 2.94, 0, 0xffcb89, 12, 5.4);
  fixture("training-ground", 1.9, 2.94, 0, 0xffcb89, 12, 5.4);
  fixture("scanning-zone", 0, 2.18, 3.92, 0xffbe6a, 6, 4.8);
  fixture("scanning-zone", 0, 3.38, 0, 0x48e9ff, 2.4, 3.5);
  const windowLight = { value: 0 };
  // Three recessed downlights, evaluated only on the target stall material.
  // The rings are part of the same mesh as the awning. Local position and
  // diffuse colour let us illuminate the rings without bleaching their paint.
  const hunting = buildings.get("hunting-area"),
    firstTarget = bulbs.length;
  for (const x of [-2.06, 0, 2.06]) add(hunting, x, 3.23, 1.76, 23, 2);
  groups.push({ building: hunting, start: firstTarget, count: 3 });
  function localLight(building, materialName, beam) {
    building.traverse((mesh) => {
      if (mesh.material?.name !== materialName) return;
      const m = mesh.material;
      m.customProgramCacheKey = () =>
        "festival-" + building.name + materialName;
      m.onBeforeCompile = (shader) => {
        shader.uniforms.targetLight = windowLight;
        shader.vertexShader =
          "varying vec3 stall;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n stall=position;",
          );
        shader.fragmentShader =
          "uniform float targetLight;varying vec3 stall;\n" +
          shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
        ${beam}
      `,
          );
      };
      m.needsUpdate = true;
    });
  }
  localLight(
    hunting,
    "paint",
    `
        float x=stall.x-clamp(floor(stall.x/2.06+.5),-1.,1.)*2.06;
        float radius=length(vec2(x,stall.y-2.12));
        float beam=(1.-smoothstep(.77,1.03,radius))*(1.-smoothstep(.46,.60,abs(stall.z-.8)));
        totalEmissiveRadiance+=targetLight*beam*diffuseColor.rgb*vec3(1.55,1.29,.94)*(.95+.12*(stall.y-2.12));
`,
  );
  // The front counter has a recessed timber face behind its projecting lip.
  const counterStart = bulbs.length;
  for (let i = -4; i <= 4; i++) add(hunting, i * 0.74, 1.19, 2.112, 15, 1);
  groups.push({ building: hunting, start: counterStart, count: 9 });
  localLight(
    hunting,
    "wood",
    `
    float distanceToLed=stall.x-.74*clamp(floor(stall.x/.74+.5),-4.,4.);
    float spill=exp(-6.*distanceToLed*distanceToLed-3.*pow(abs(stall.y-1.19),2.));
    float counter=smoothstep(1.25,1.68,stall.z)*(1.-smoothstep(1.36,1.42,stall.y))*(1.-smoothstep(3.25,3.6,abs(stall.x)));
    totalEmissiveRadiance+=targetLight*counter*(.19+.78*spill)*diffuseColor.rgb*vec3(1.35,.87,.38);
  `,
  );
  // Isolate the three training dummies from the rails and their dark bases.
  localLight(
    buildings.get("critical-strike"),
    "paint",
    `
    float lane=clamp(floor(stall.x/2.39+.5),-1.,1.);
    float body=smoothstep(1.42,1.55,stall.y)*(1.-smoothstep(.93,1.24,abs(stall.z)));
    vec3 hue=lane<-.5?vec3(.04,1.,.28):lane>.5?vec3(1.,.52,.015):vec3(1.,.035,.018);
    float ink=1.-smoothstep(.735,.78,stall.z);
    float shade=.23+.16*smoothstep(1.5,3.9,stall.y)+.12*abs(stall.x-2.39*lane);
    totalEmissiveRadiance+=targetLight*body*ink*hue*shade;
  `,
  );
  // Pools of amber light on the stage planks retain the wood texture.
  localLight(
    buildings.get("critical-strike"),
    "wood",
    `
    float lateral=stall.x-clamp(floor(stall.x/2.39+.5),-1.,1.)*2.39;
    vec2 offset=vec2(lateral,stall.z-.4);
    float pool=exp(-.66*dot(offset,offset));
    float deck=1.-smoothstep(.03,.14,abs(stall.y-.94));
    totalEmissiveRadiance+=targetLight*deck*(.32+.87*pool)*diffuseColor.rgb*vec3(1.15,.88,.58);
  `,
  );
  // Each pane in the ribbon windows is a separate 24-vertex box.
  const swatches = [
    0xff9342, 0xff4b92, 0x9964ff, 0x369cff, 0x12ebba, 0xffcf52,
  ].map((hex) => new T.Color(hex));
  for (const id of ["decoding-lab", "scanning-zone"])
    buildings.get(id).traverse((mesh) => {
      if (mesh.material?.name !== "Glazed ceramic") return;
      const section = [mesh.name, mesh.parent.name, mesh.parent.userData.name]
        .join(" ")
        .replaceAll("_", " ");
      if (!/ribbon windows|recessed gallery|rear elevation/i.test(section))
        return;
      const position = mesh.geometry.attributes.position;
      const pane = new T.BufferAttribute(
        new Float32Array(position.count * 3),
        3,
      );
      for (let i = 0; i < position.count; i += 24) {
        const column =
          id === "scanning-zone"
            ? i / 24
            : Math.floor(i / 48) + (i % 48 ? 2 : 0);
        const c = swatches[column % swatches.length];
        for (let j = i; j < i + 24 && j < position.count; j++)
          pane.setXYZ(j, c.r, c.g, c.b);
      }
      mesh.geometry.setAttribute("pane", pane);
      const material = mesh.material.clone();
      mesh.material = material;
      material.customProgramCacheKey = () => "festival-window";
      material.onBeforeCompile = (shader) => {
        shader.uniforms.windowLight = windowLight;
        shader.vertexShader =
          "attribute vec3 pane; varying vec3 paneTint;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n paneTint=pane;",
          );
        shader.fragmentShader =
          "uniform float windowLight; varying vec3 paneTint;\n" +
          shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\n totalEmissiveRadiance += windowLight*paneTint;",
          );
      };
    });
  world.updateMatrixWorld(true);
  world.traverse((o) => {
    const m = o.material;
    if (!m?.emissive) return;
    const training = o.userData.area === "training-ground";
    const dome = training && m.name === "glass";
    const scanner = m.name === "Atrium glazing";
    const glass =
      /^(glass|light|lantern glass|amber glazing|lamp|low-e glazing|atrium glazing)$/i.test(
        m.name,
      );
    const road = o.userData.walkway;
    const steel = training && m.name === "brass";
    if (glass || road || o.userData.area) {
      const target = scanner
        ? 0x18c6ec
        : glass
          ? 0xff861b
          : road
            ? 0xba6020
            : 0x45200a;
      const power = scanner
        ? 0.48
        : dome
          ? 0.028
          : training
            ? glass
              ? 1.14
              : 0.045
            : glass
              ? 1.85
              : road
                ? 0.8
                : 0.36;
      materials.set(m, {
        base: m.emissive.clone(),
        opacity: m.opacity,
        litOpacity: dome ? 0.085 : scanner ? 0.51 : glass ? 0.96 : m.opacity,
        target: steel
          ? new T.Color(0x074182)
          : new T.Color(target).multiplyScalar(power),
      });
    }
    if (o.name === "furniture/lamp" && !lamps.size) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, matrix);
        const v = new T.Vector3().setFromMatrixPosition(matrix);
        lamps.add(v);
        add(world, v.x, v.y + 2.35, v.z, 25, 2);
        add(world, v.x, v.y + 0.25, v.z, 92, 0.27, halos);
      }
    }
  });
  // Cut the actual triangles at regularly spaced planes. The outermost
  // intersection of the roof on either side is a point on its eave.
  for (const building of buildings.values()) {
    if (building.name === "hunting-area") {
      const start = bulbs.length;
      // Eleven canvas stripes, each with a strand down the centre and seam.
      // Project onto both slopes so the lamps follow the asymmetric awning.
      const roof = [],
        ray = new T.Raycaster();
      building.traverse((o) => {
        if (o.material?.name === "paint") roof.push(o);
      });
      ray.ray.direction.set(0, -1, 0);
      const hues = [
        0xffbc46, 0xff426c, 0x44e6ff, 0xffca67, 0x56ffb5, 0xba70ff,
      ].map((v) => new T.Color(v));
      for (let col = -10; col <= 10; col++) {
        for (let row = -5; row <= 5; row++) {
          building.localToWorld(
            ray.ray.origin.set(col * 0.375, 7, row * 0.423),
          );
          const hit = ray.intersectObjects(roof, false)[0];
          if (!hit || hit.point.y < 3.4) continue;
          hit.point.y += 0.036;
          const hue =
            col % 2 === 0 ? hues[(col + row + 24) % hues.length] : hues[0];
          bulbs.push([hit.point, 12, hue]);
        }
      }
      for (let col = -5; col <= 5; col++)
        add(building, col * 0.75, 3.88, 2.29, 16, 2);
      groups.push({ building, start, count: bulbs.length - start });
      continue;
    }
    if (building.name === "critical-strike") {
      const start = bulbs.length;
      for (let i = -8; i <= 8; i++) add(building, i * 0.45, 2.49, -2.55, 15, 1);
      for (const side of [-1, 1])
        for (let i = -5; i <= 5; i++)
          add(building, side * 3.84, 2.49, i * 0.45, 15, 1);
      groups.push({ building, start, count: bulbs.length - start });
      continue;
    }
    if (building.name === "escape-room") {
      const start = bulbs.length;
      // Local dimensions of the stone arch in the authored cave model.
      const radius = 2.03,
        spring = 2.16;
      for (let i = 0; i <= 24; i++) {
        const angle = (i * Math.PI) / 24;
        add(
          building,
          radius * Math.cos(angle),
          spring + radius * Math.sin(angle),
          3.385,
          18,
          2,
        );
      }
      for (const side of [-1, 1])
        for (let i = 1; i <= 6; i++)
          add(building, radius * side, spring - i * 0.26, 3.34, 18, 2);
      // Project a deterministic, staggered field onto the turf. Only the
      // first surface along each ray receives light, never the cipher.
      const ray = new T.Raycaster(),
        green = [];
      building.traverse((o) => {
        if (
          o.isMesh &&
          o.material.name === "paint" &&
          o.parent.name !== "Cipher"
        )
          green.push(o);
      });
      ray.ray.direction.set(0, -1, 0);
      const palette = [0xffbe43, 0xffec98, 0x6bffe4, 0xff8050].map(
        (c) => new T.Color(c),
      );
      for (let i = 0; i < 190; i++) {
        const r = Math.sqrt((i + 0.5) / 190),
          a = i * 2.399963;
        building.localToWorld(
          ray.ray.origin.set(
            4.9 * r * Math.cos(a),
            8,
            3.78 * r * Math.sin(a) - 0.4,
          ),
        );
        const hit = ray.intersectObjects(green, false)[0];
        if (!hit || hit.point.y < 1.85) continue;
        hit.point.y += 0.045;
        bulbs.push([hit.point, 10 + (i % 4), palette[i % 4]]);
      }
      groups.push({ building, start, count: bulbs.length - start });
      continue;
    }
    const arena = building.name === "battlefield",
      dome = building.name === "training-ground";
    const rim = new Map(),
      step = 0.46;
    building.traverse((o) => {
      if (!o.isMesh) return;
      const material = o.material.name;
      if (
        arena || dome
          ? material !== "stone"
          : !/^(paint|roof|ivory limestone)$/i.test(material)
      )
        return;
      const { index, attributes } = o.geometry,
        vertices = attributes.position;
      const minHeight = arena ? 4.75 : dome ? 0.54 : 2.4;
      const a = new T.Vector3(),
        b = a.clone(),
        point = a.clone();
      for (let i = 0; i < (index?.count ?? vertices.count); i++) {
        const j = i % 3 === 2 ? i - 2 : i + 1;
        a.fromBufferAttribute(vertices, index ? index.getX(i) : i);
        b.fromBufferAttribute(vertices, index ? index.getX(j) : j);
        if (Math.max(a.y, b.y) < minHeight) continue;
        for (const axis of ["x", "z"]) {
          const cross = axis === "x" ? "z" : "x";
          if (Math.abs(a[axis] - b[axis]) < 0.0001) continue;
          for (
            let k = Math.ceil(Math.min(a[axis], b[axis]) / step);
            k <= Math.max(a[axis], b[axis]) / step;
            k++
          ) {
            point.lerpVectors(a, b, (k * step - a[axis]) / (b[axis] - a[axis]));
            if (point.y < minHeight) continue;
            const key = axis + k + ":" + Math.sign(point[cross]),
              score = Math.abs(point[cross]) + 0.015 * point.y;
            if (score > (rim.get(key)?.score ?? 0.4))
              rim.set(key, { score, p: point.clone(), o });
          }
        }
      }
    });
    const placed = [],
      start = bulbs.length;
    for (const { o, p } of rim.values()) {
      o.localToWorld(p);
      if (placed.some((v) => v.distanceToSquared(p) < 0.13)) continue;
      placed.push(p);
      bulbs.push([p, arena ? 18 : 15]);
    }
    groups.push({ building, start, count: bulbs.length - start });
  }
  treeLights(world, bulbs, groups);
  // Depth testing keeps the back of the light string behind the roof.
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      bulbs.flatMap(([p]) => p.toArray()),
      3,
    ),
  );
  geometry.setAttribute(
    "bulbColor",
    new T.Float32BufferAttribute(
      bulbs.flatMap(([, r, c]) =>
        c?.isColor ? c.toArray() : [1, 0.36, 0.035],
      ),
      3,
    ),
  );
  geometry.setAttribute(
    "fixture",
    new T.Float32BufferAttribute(
      bulbs.flatMap(([, r, c, y = 0, x = 0]) => [r / 20, y, x]),
      3,
    ),
  );
  geometry.setAttribute(
    "branch",
    new T.Float32BufferAttribute(
      bulbs.flatMap(([, r, c, y, x, z = 0, xx = 0, xz = 0]) => [z, xx, xz]),
      3,
    ),
  );
  // Inspection temporarily hides foreground buildings and tree instances.
  // Clip each string at the same time as its host, including during a tour.
  const active = new T.Float32BufferAttribute(
    new Float32Array(bulbs.length).fill(1),
    1,
  );
  geometry.setAttribute("enabled", active);
  world.userData.syncLights = () => {
    for (const { building, batch, i, start, count } of groups) {
      const visible = building
        ? building.visible
        : batch.instanceMatrix.array[i * 16 + 13] > -19;
      active.array.fill(+visible, start, start + count);
    }
    active.needsUpdate = true;
  };
  world.userData.syncLights();
  const uniforms = {
    windTime: { value: 0 },
    light: { value: 0 },
    size: { value: 1 },
    clock: { value: 0 },
  };
  const lights = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: T.AdditiveBlending,
      vertexShader: `uniform float size,clock,windTime;varying float pulse;
    attribute float enabled;attribute vec3 bulbColor,fixture,branch;varying vec3 glow;
    void main(){
      if(enabled<.5){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      glow=bulbColor;
      vec3 anchor=position;
      anchor.xz+=branch.yz*fixture.y*.014*sin(windTime*1.37+fixture.z)
        +vec2(-branch.z,branch.y)*fixture.y*.009*cos(windTime+branch.x);
      vec4 p=modelViewMatrix*vec4(anchor,1.);
      p.z+=.095;
      gl_Position=projectionMatrix*p;
      gl_PointSize=size*fixture.x;
      pulse=fixture.y>0.?1.2+.29*sin(clock*2.+position.x+position.z):.92+.08*sin(clock*2.+position.x*3.+position.z);
    }`,
      fragmentShader: `uniform float light;varying float pulse;varying vec3 glow;
    void main(){
      float d=length(gl_PointCoord-.5)*2.;
      vec3 hue=glow*exp(-4.*d)+mix(glow,vec3(1.),.39)*(1.-smoothstep(.06,.28,d));
      gl_FragColor=vec4(hue,light*pulse);
    }`,
    }),
  );
  world.parent.add(lights);
  lights.renderOrder = 92;
  lights.visible = false;
  return (brightness, t, zoom, dot, scale = 1, windTime = 0) => {
    for (const { line } of trim) {
      line.visible = brightness > 0;
      line.material.uniforms.level.value = 0.94 * brightness;
    }
    windowLight.value = brightness * 0.94;
    uniforms.windTime.value = windTime;
    lights.visible = brightness > 0;
    uniforms.clock.value = t;
    uniforms.light.value = brightness;
    uniforms.size.value = Math.min(42, 20 * scale * zoom);
    for (const { lamp, power } of fixtures) lamp.intensity = brightness * power;
    for (const [m, { base, opacity, target, litOpacity }] of materials) {
      m.emissive.copy(base).lerp(target, brightness);
      m.opacity = opacity + (litOpacity - opacity) * brightness;
    }
    if (!brightness) return;
    for (const [v, r, a] of halos)
      dot(v.x, v.y, v.z, r * zoom, 0xff9729, brightness * a);
  };
}
