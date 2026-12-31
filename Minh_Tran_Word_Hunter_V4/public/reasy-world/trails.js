import * as T from "../vendor/three/three.module.min.js";

// One strip per spark. Evaluate drag and gravity at successive ages on the GPU.
// This keeps a continuous bright filament even at low frame rates.
export function ribbons(scene) {
  const g = new T.InstancedBufferGeometry(),
    steps = 22,
    capacity = 8192;
  const vertices = [],
    indices = [];
  for (let i = 0; i <= steps; i++) {
    vertices.push(i / steps, -1, 0, i / steps, 1, 0);
    const k = i * 2;
    if (i < steps) indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  g.setIndex(indices);
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  function buffer(name) {
    const a = new T.InstancedBufferAttribute(
      new Float32Array(capacity * 4),
      4,
    ).setUsage(T.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  }
  const origin = buffer("originAge"),
    arc = buffer("arc"),
    tint = buffer("tint");
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      vertexShader: `
 attribute vec4 originAge,arc,tint;
 varying vec3 radiance;
 varying vec3 uvTrail;
 void main(){
   float age=originAge.w, tail=position.x;
   float f=age-tail*min(age,arc.w);
   float drag=exp(-2.05*f);
   vec3 p=(modelViewMatrix*vec4(originAge.xyz,1.)).xyz;
   p+=arc.xyz*(1.-drag);
   p.y-=1.62*f*f;
   vec2 velocity=arc.xy*2.05*drag-vec2(0.,3.24*f);
   vec2 normal=normalize(vec2(-velocity.y,velocity.x)+vec2(.0001));
   p.xy+=normal*position.y*(.245-.11*tail);
   gl_Position=projectionMatrix*vec4(p,1.);
   radiance=tint.rgb*tint.a;
   uvTrail=vec3(tail,position.y,f);
 }`,
      fragmentShader: `
 varying vec3 radiance,uvTrail;
 void main(){
   float edge=abs(uvTrail.y);
   float core=exp(-edge*edge*30.);
   float glow=exp(-edge*edge*3.5);
   float grit=.84+.16*sin(uvTrail.z*128.);
   float fade=pow(max(0.,1.-uvTrail.x),.78);
   gl_FragColor=vec4(radiance*(.94*core+.25*glow),fade*grit);
 }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 99;
  mesh.visible = false;
  scene.add(mesh);
  const color = new T.Color();
  let n = 0;
  return {
    add(center, age, x, y, z, len, hex, alpha) {
      if (n >= capacity || age <= 0 || alpha <= 0) return;
      origin.setXYZW(n, center.x, center.y, center.z, age);
      arc.setXYZW(n, x, y, z, len);
      color.setHex(hex);
      tint.setXYZW(n++, color.r, color.g, color.b, alpha);
    },
    flush() {
      mesh.visible = n > 0;
      g.instanceCount = n;
      if (n)
        for (const a of [origin, arc, tint]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n * 4);
          a.needsUpdate = true;
        }
      n = 0;
    },
  };
}
