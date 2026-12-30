import * as T from './vendor/three/three.module.min.js';

const {clamp, smoothstep, lerp} = T.MathUtils;
const tau = 2 * Math.PI;
const bell = x => Math.exp(-x*x);
const skin = (color, roughness) => new T.MeshStandardMaterial({
  color, roughness, emissive: color, emissiveIntensity: .055, side: T.DoubleSide
});

// Parameterised surfaces share vertices between rows, including the hollow ear
// shell and the eyelid margins. The same coordinates drive the moving features.
function surface(columns, rows, point, reverse = false) {
  const positions = [], indices = [], uv = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const u = col/columns, v = row/rows;
      positions.push(...point(u, v));
      uv.push(u, v);
      if (row && col) {
        const d = positions.length/3 - 1, c = d-1, b = d-columns-1, a = b-1;
        if (reverse) indices.push(a,c,b, c,d,b);
        else indices.push(a,b,c, b,d,c);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  return geometry;
}

function detail(parent, geometry, material) {
  const mesh = new T.Mesh(geometry, material);
  parent.add(mesh);
  return mesh;
}

// Build the cheeks, nose bridge, eye sockets and whisker pads on a single
// continuous surface. Pin each facial landmark to this very same surface.
function skull(profile) {
  const {headWidth, faceWidth, muzzleLength} = profile;
  const width = y => .353 * headWidth * faceWidth *
    (1 + .044*bell((y+.072)/.17) - .016*bell((y-.18)/.134));
  const radius = y => Math.sqrt(Math.max(0, 1-(y/.314)**2));
  function contour(y, z, cosine) {
    const offset = z/(headWidth*faceWidth);
    const cheek = Math.hypot(offset,.015)-.015*bell(offset/.039);
    const base = cosine * radius(y) * .303 - .016;
    if (cosine <= 0) return base*1.06;
    const brow = bell((y-.103)/.039) * bell((cheek-.14)/.087);
    const socket = bell((y-.033)/.059) * bell((cheek-.143)/.082);
    const nose = bell(cheek/.084) * bell((y+.068)/.108);
    const philtrum = bell(cheek/.039) * bell((y+.122)/.078);
    const pads = bell((cheek-.064)/.097) * bell((y+.146)/.075);
    const padRadius = ((cheek-.108)/.085)**2+((y+.14)/.081)**2;
    const padDome = Math.max(0,1-.5*padRadius)**1.65;
    const jaw = bell(cheek/.139) * bell((y+.232)/.055);
    const smile = bell((y+.197)/.022) * bell((cheek-.051)/.087);
    const temple = bell((cheek-.220)/.084)*bell((y+.089)/.085);
    return base + smoothstep(cosine,0,.48) * (
      .026*brow - .014*socket + (profile.id==='chubby'?.046:.028)*temple +
      muzzleLength*(.095*nose + .047*philtrum + .037*pads +
        .108*padDome + .103*jaw - .021*smile)
    );
  }
  // Concentrate tessellation around the muzzle, eyes and blaze.
  const geometry = surface(132, 80, (u,v) => {
    const angle = tau*(u-.5) - .52*Math.sin(tau*(u-.5));
    const level = Math.sin((v-.5)*Math.PI);
    const y = .314*level*(.785+.215*level**2);
    const z = width(y)*radius(y)*Math.sin(angle);
    return [contour(y,z,Math.cos(angle)), y*profile.headHeight, z];
  }, true);
  function front(y,z) {
    const localY = y/profile.headHeight;
    const ratio = z/(width(localY)*radius(localY));
    return contour(localY,z,Math.sqrt(Math.max(0,1-ratio*ratio)));
  }
  return {geometry,front};
}

// Local occlusion in the orbit, under the whisker pads and at each follicle.
// This modulates the existing coat so it works with any pigmentation.
function shadeFace(geometry, profile) {
  const {position,color} = geometry.attributes;
  if (!color) return;
  const orbitalZ = .143 * profile.headWidth * Math.sqrt(profile.faceWidth);
  const speck = new T.Color('#342b2a');
  const tint = new T.Color();
  for (let i=0;i<position.count;i++) {
    if (position.getX(i)<.11) continue;
    const y = position.getY(i)/profile.headHeight, z = position.getZ(i);
    const cheek = Math.abs(z);
    const orbit = Math.hypot((cheek-orbitalZ)/.08,(y-.033)/.052)/profile.eyeSize;
    const socket = bell((orbit-.72)/.72);
    const corner = bell((cheek-.068)/.083)*bell((y+.193)/.016);
    const pad = Math.hypot((cheek-.076)/.086,(y+.132)/.068);
    const seam = bell((pad-1)/.26)*smoothstep(-y,.062,.149);
    let shadow = 1-.17*socket-.25*corner+.47*bell(pad/.72)-.29*seam;
    if (cheek<.147 && y<-.089 && y>-.175) {
      for (let row=0;row<3;row++) {
        const col = Math.round((cheek-.068+.009*row)/.021);
        if (col<0 || col>3) continue;
        const anchorY = -.121+.006*col-.014*row;
        const anchorZ = .068-.009*row+.021*col;
        shadow -= .29*bell((y-anchorY)/.0042)*bell((cheek-anchorZ)/.005);
      }
    }
    tint.fromBufferAttribute(color,i).multiplyScalar(shadow);
    if (profile.id==='cow') {
      const spot = Math.hypot((z+.035)/.021,(y+.077)/.016);
      tint.lerp(speck,1-smoothstep(spot,.53,1.04));
    }
    color.setXYZ(i,tint.r,tint.g,tint.b);
  }
}

// The iris is procedural in socket space. The pupil moves under the eyelid,
// while the catch light belongs to the independent clear corneal surface.
function irisMaterial(profile, gaze) {
  const material = new T.MeshStandardMaterial({color:profile.eyeColor,roughness:.49});
  material.onBeforeCompile = shader => {
    shader.uniforms.gaze = {value:gaze};
    shader.vertexShader = 'varying vec2 orbit;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\norbit = uv;');
    shader.fragmentShader = 'varying vec2 orbit;\nuniform vec2 gaze;\n' +
      shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p = orbit - gaze;
      float r = length(p);
      float a = atan(p.y,p.x);
      float fibers = .13*sin(131.*a + 5.*sin(37.*a + r)) + .12*sin(74.*a + 2.*r);
      vec3 iris = diffuseColor.rgb * (.94 + fibers + .19*sin(16.*a + r*5.) + .21*sin(8.*r));
      iris *= (1. - .76*smoothstep(.68,1.,r))*(1.-.56*smoothstep(.03,.76,orbit.y));
      float pupil = length(p*vec2(1.71,1.54));
      iris = mix(vec3(.005,.004,.004), iris, smoothstep(.957,1.07,pupil));
      diffuseColor.rgb = mix(iris,vec3(.038,.021,.014),smoothstep(1.03,1.22,r));
      totalEmissiveRadiance += diffuseColor.rgb * .18;
      `);
  };
  material.customProgramCacheKey = ()=>'pet-iris';
  return material;
}

function cornea() {
  const material = new T.MeshPhysicalMaterial({
    color:'#ecebe1', transparent:true, opacity:.048, roughness:.135,
    clearcoat:1, clearcoatRoughness:.11, depthWrite:false, ior:1.374
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 corneaUV;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ncorneaUV = uv;');
    shader.fragmentShader = 'varying vec2 corneaUV;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewer = normalize(vViewPosition);
      vec3 reflected = reflect(-viewer, normal);
      float sky = smoothstep(.24,.68,reflected.y);
      float glint = pow(max(0.,dot(reflected, normalize(vec3(-.34,.54,.81)))),64.);
      float smallGlint = pow(max(0.,dot(reflected, normalize(vec3(.31,.68,.69)))),194.);
      vec2 point = corneaUV + vec2(.27,-.36) - viewer.xy*.12;
      float softBox = 1.-smoothstep(.066,.14,length(point));
      float pin = 1.-smoothstep(.025,.07,length(point+vec2(.22,-.04)));
      outgoingLight += vec3(1.)*(softBox*2.+pin);
      diffuseColor.a += softBox*.87+pin*.74;
      outgoingLight += vec3(.8,.91,1.)*(sky*.21+glint*1.8+smallGlint*.96);
      diffuseColor.a += sky*.089 + glint*.77 + smallGlint*.53;
      #include <opaque_fragment>
    `);
  };
  return material;
}

function makeEye(head, profile, front, side) {
  const centerZ = .143*profile.headWidth*Math.sqrt(profile.faceWidth);
  const centerY = .033*profile.headHeight;
  const width = .075*profile.eyeSize;
  const opening = profile.eyeSize * (profile.id==='chubby'?.93:profile.id==='cow'?.98:1.03);
  const slope = profile.id==='chubby'?.004:profile.id==='cow'?.009:.0065;
  const gaze = new T.Vector2();
  const cols = 36, rows = 13;
  const geometry = surface(cols, rows, ()=>[0,0,0], side===1);
  const ring = surface(cols, 4, ()=>[0,0,0], side===-1);
  const lower = surface(cols, 4, ()=>[0,0,0], side===1);
  const liner = skin(profile.id==='chubby'?'#392d28':'#34251f',.54);
  const iris = detail(head,geometry,irisMaterial(profile,gaze));
  const lens = detail(head,geometry,cornea());
  lens.position.x = .0008;
  detail(head,ring,liner);
  detail(head,lower,liner);
  const position = geometry.attributes.position, uv = geometry.attributes.uv;
  const irisRadius = .061*profile.eyeSize;
  let lastBlink = -1, lastSmile = -1;
  return (blink, gazeX, gazeY, smile, bright, sad) => {
    iris.material.emissive?.setHex(bright?0x302510:0);
    if(sad)gazeY-=.33;
    // Hold a gentle, closed arc while chewing, licking or being petted.
    blink = Math.min(1,blink*(1+.61*smile));
    gaze.set(-gazeX*.146,gazeY*.107);
    if (Math.abs(lastBlink-blink)<.002 && Math.abs(lastSmile-smile)<.006) return;
    iris.visible = lens.visible = blink<.995;
    lastBlink = blink; lastSmile = smile;
    const lidRise = profile.eyeSize*(.019*smile-.005);
    for (let i=0;i<=cols;i++) {
      const u = i/cols*2-1, z = side*(centerZ + width*u);
      const arch = Math.pow(Math.max(0,1-u*u),.67);
      const base = centerY + slope*u;
      const top = base + arch*lerp(.046*opening*(1+.078*u),lidRise,blink);
      const bottom = base + arch*lerp(-.044*opening*(1-.083*u),lidRise,blink);
      const bulge = arch*(.019*profile.eyeSize)*(1-.62*blink);
      const socketX = (y) => front(y,z) + .0047 + bulge * (1 - .86*((y-base)/(.055*opening))**2);
      for (let j=0;j<=rows;j++) {
        const y=lerp(bottom,top,j/rows);
        const index=j*(cols+1)+i;
        position.setXYZ(index,socketX(y),y,z);
        uv.setXY(index,side*u*width/irisRadius,(y-centerY)/irisRadius);
      }
      for(let j=0;j<=4;j++) {
        const slide=j/4, index=j*(cols+1)+i;
        const yTop = top+slide*(.003+.008*arch)*(1-.49*blink);
        const yBottom = bottom-slide*(.002+.0035*arch)*(1-.49*blink);
        const curve = .003*Math.sin(Math.PI*slide);
        ring.attributes.position.setXYZ(index,lerp(socketX(top)+.001,front(yTop,z),slide)+curve,yTop,z);
        lower.attributes.position.setXYZ(index,lerp(socketX(bottom)+.001,front(yBottom,z),slide)+curve,yBottom,z);
      }
    }
    uv.needsUpdate = true;
    for(const g of [geometry,ring,lower]){
      g.attributes.position.needsUpdate=true;
      g.computeVertexNormals();g.computeBoundingSphere();
    }
  };
}

function makeNose(head, profile, front) {
  const base = new T.Color(profile.noseColor), colors=[];
  const geometry = surface(48,24,(u,v)=>{
    const a=2*u-1, arch=Math.sqrt(1-a*a);
    const y=profile.headHeight*(-.092+arch*lerp(-.034*(1-.75*Math.abs(a)),.016+.008*Math.abs(a),v));
    const z=a*.05*profile.faceWidth;
    const recess=Math.exp(-(((Math.abs(a)-.674)/.18)**2 + ((v-.44-Math.abs(a)*.19)/.173)**2));
    const cleft=bell(a/.065)*(1-v);
    const x=front(y,z)-.006+arch*(.035*Math.sin(v*Math.PI)**.48-.009*recess-.006*cleft);
    const tint=base.clone().multiplyScalar(.88+.2*v-.97*recess-.29*cleft);
    if(profile.id==='cow'){
      const spot = Math.hypot((a+.658)*.88,(v-.82)*.74);
      tint.lerp(new T.Color('#302721'),1-smoothstep(spot,.21,.30));
    }
    colors.push(tint.r,tint.g,tint.b);
    return [x,y,z];
  },true);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const noseMaterial=new T.MeshPhysicalMaterial({
    vertexColors:true,roughness:.46,clearcoat:.21,clearcoatRoughness:.36,
    emissive:profile.noseColor,emissiveIntensity:.035
  });
  detail(head,geometry,noseMaterial);
}

function makeMouth(head,profile,front) {
  const lip = skin(profile.id==='chubby'?'#3f302d':'#704b40',.67);
  const height = profile.headHeight;
  detail(head,surface(2,14,(u,v)=>{
    const y=(-.111-.062*v)*height, z=(u-.5)*(.0025+.0032*v);
    return [front(y,z)+.004,y,z];
  }),lip);
  const corners = surface(56,3,()=>[0,0,0]);
  detail(head,corners,lip);
  const tongue = detail(head,surface(22,14,(u,v)=>{
    const z=(u*2-1)*.039*(1-.16*v);
    return [.029*Math.sin(v*1.77)+.004*Math.sin(u*Math.PI)-.002*bell(z/.005),
      -.035*v*Math.pow(Math.sin(u*Math.PI),.54),z];
  }),skin('#dd8582',.40));
  const origin=-.173*height;
  tongue.position.set(front(origin,0)+.003,origin,0);
  const opening=detail(head,new T.SphereGeometry(1,20,14),skin('#592932',.8));
  opening.position.copy(tongue.position);
  let lastSmile=-1;
  return (chew,smile,yawn)=>{
    opening.visible=yawn>.01;
    opening.scale.set(.014,.052*yawn,.049*Math.sqrt(yawn));
    opening.position.y=origin-.024*yawn;
    tongue.position.y=origin-.054*yawn;
    const amount=Math.max(chew,yawn,profile.id==='cow'?.55:0);
    tongue.visible=amount>.05;
    tongue.scale.set(1.17*amount,amount, .62+.29*amount);
    if(Math.abs(lastSmile-smile)<.004)return;
    lastSmile=smile;
    for(let i=0;i<=56;i++){
      const t=i/28-1;
      const z=t*.128*profile.faceWidth;
      const curved = -.173-.016*Math.sin(Math.PI*Math.abs(t)) - .009*t*t + smile*.015*t*t;
      for(let j=0;j<=3;j++){
        const y=(curved + (j/3-.5)*(.001+.006*(1-t*t)))*height;
        corners.attributes.position.setXYZ(j*57+i,front(y,z)+.0035,y,z);
      }
    }
    corners.attributes.position.needsUpdate=true;
    corners.computeVertexNormals();corners.computeBoundingSphere();
  };
}

// Batch tapered bristles in a single mesh, avoiding one draw call per hair.
function bristles(parent, lines, color, opacity) {
  const positions=[],indices=[];
  for(const {path,width,segments} of lines){
    const start=positions.length/3;
    for(let i=0;i<=segments;i++){
      const t=i/segments, p=path(t), r=width*(1-t*.98);
      positions.push(p.x,p.y+r,p.z, p.x-r,p.y-r*.5,p.z, p.x+r,p.y-r*.5,p.z);
      if(i>0)for(let k=0;k<3;k++){
        const a=start+(i-1)*3+k,b=start+(i-1)*3+(k+1)%3;
        indices.push(a,b,a+3, b,b+3,a+3);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  detail(parent,geometry,new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity,depthWrite:false}));
}

function makeWhiskers(head,profile,front) {
  const hairs=[];
  for(const side of [-1,1]){
    for(let i=0;i<12;i++){
      const row=Math.floor(i/4), col=i%4;
      const y=profile.headHeight*(-.121+.006*col-.014*row);
      const z=side*(.068-.009*row+.021*col);
      const x=front(y,z);
      const lift=.067-row*.056+col*.012+.022*Math.sin(i*2+side);
      const spread=.24+.14*Math.sin(i*.59+.32)**2;
      hairs.push({
        width:.0012+.00018*Math.sin(i),segments:10,
        path:t=>new T.Vector3(x+t*(.12-.13*t),y+t*(lift-.065*t),z+side*spread*t)
      });
    }
    for(let i=0;i<4;i++){
      const z=side*(.12+.023*i), y=.100, x=front(y,z);
      hairs.push({
        width:.001,segments:7,
        path:t=>new T.Vector3(x+.043*t, y+(.135-i*.014)*t, z+side*.064*t*t)
      });
    }
  }
  bristles(head,hairs,'#fff3dc',.63);
}

function makeEar(head,profile,side,addFur) {
  const root = new T.Group();
  head.add(root);
  root.position.set(.003,.137*profile.headHeight,side*.177*profile.headWidth);
  root.scale.set(profile.earSize,profile.earSize*profile.earShape,profile.earSize);
  const edge=new T.CatmullRomCurve3([
    [-.010,-.072,-.101],[-.042,-.068,.087],[-.031,.058,.158],
    [-.048,.242,.174],[-.056,.345,.139],[-.026,.307,.051],
    [.029,.161,-.100],[.045,.047,-.141]
  ].map(([x,y,z])=>new T.Vector3(x,y,z*side)),true);
  const center=new T.Vector3(-.089,.103,.025*side);
  function cup(u, radius, outside) {
    const point=edge.getPoint(u);
    point.lerpVectors(center,point,radius);
    if(outside) point.x -= .073*Math.sqrt(1-radius*radius);
    else point.x += .035*Math.sin(Math.PI*radius)**2;
    return point;
  }
  const outer=surface(44,15,(u,v)=>cup(u,Math.sin(Math.PI*.5*v),true).toArray(),side===1);
  addFur(root,outer,'ear',{count:1250,length:.016});
  const pigment = new T.Color(profile.id==='chubby'?'#ad8c85':'#c38d79');
  const colors=[];
  const inner=surface(44,18,(u,v)=>{
    const p=cup(u,v,false);
    const shading=.33+.57*smoothstep(v,.18,.73)+.07*Math.sin(20*u+v*4)
      +.11*Math.cos(32*u+v*6)*smoothstep(v,.21,.72);
    const shade=pigment.clone().multiplyScalar(shading);
    colors.push(shade.r,shade.g,shade.b);return p.toArray();
  },side!==1);
  inner.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const lining=skin('#ffffff',.79);
  lining.emissive.copy(pigment);
  lining.vertexColors=true;
  detail(root,inner,lining);
  const rim=surface(44,10,(u,v)=>{
    const p=cup(u,.99,true);
    const inward=cup(u,.855,false);
    p.lerp(inward,v);
    const arch=Math.sin(Math.PI*v);
    p.x+=.036*arch;
    p.y+=(p.y-.1)*.153*arch;
    p.z+=(p.z-.015*side)*.14*arch;
    return p.toArray();
  },side===1);
  addFur(root,rim,'ear',{count:700,length:.013});
  const down=[];
  for(let i=0;i<68;i++){
    const u=i/68,rootPoint=cup(u,.883,false);
    const tip=cup(u+.043,.40+.25*Math.sin(i*123.27)**2,false);
    down.push({
      width:.0013,segments:4,
      path:t=>{
        const p=rootPoint.clone().lerp(tip,t);
        p.x+=.024+.024*Math.sin(t*Math.PI);
        return p;
      }
    });
  }
  bristles(root,down,'#ecd9bd',.47);
  return (time,flick,droop)=>{
    root.rotation.x=side*(.56*droop+.026+.022*Math.sin(time*1.85+side)+flick*.17);
    root.rotation.y=side*(-.31+flick*.27);
    root.rotation.z=-.016-flick*.27;
  };
}

export function createFace(head,profile,addFur) {
  const {geometry,front}=skull(profile);
  addFur(head,geometry,'head',{count:14000,length:.018});
  shadeFace(geometry, profile);
  const eyes=[-1,1].map(side=>makeEye(head,profile,front,side));
  const ears=[-1,1].map(side=>makeEar(head,profile,side,addFur));
  makeNose(head,profile,front);
  const mouth=makeMouth(head,profile,front);
  makeWhiskers(head,profile,front);
  const animate=({time=0,blink=0,gazeX=0,gazeY=0,chew=0,smile=0,bright=false,sad=false,droop=0,yawn=0,earFlick=0}={})=>{
    for(const eye of eyes)eye(clamp(blink,0,1),gazeX,gazeY,smile,bright,sad);
    ears[0](time,earFlick,droop);
    ears[1](time,earFlick*.62,droop);
    mouth(chew,smile,yawn);
  };
  animate();
  return animate;
}
