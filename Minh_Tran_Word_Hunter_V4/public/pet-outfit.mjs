import * as T from './vendor/three/three.module.min.js';

const { smoothstep, lerp } = T.MathUtils;
const styles = { tank:1, hoodie:2, jersey:3 };
const bell = x => Math.exp(-x*x);

// Cut in the undeformed skin's coordinate system. The pattern is graded to
// each torso and leg length, so even the chubby cat has open armholes.
function tailor(skin, rig, p, style) {
  const { position, normal } = skin.attributes;
  const height = 1 + .71*(p.bodyWeight-1);
  const cuts = new Float32Array(position.count);
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i);
    const v=(y-rig.offset-.82)/height, w=Math.abs(position.getZ(i))/p.bodyWeight;
    const hem=x+.30+.095*Math.tanh(v*6);
    const notch=style===3 ? .087*Math.max(0,1-w/.168)*smoothstep(x,.5,.67) : 0;
    const collar=((style===2 ? .762 : .722)-x-.93*v-notch)*.74;
    const sleeve=style===1
      ? Math.max(.183-x, x-.61, v+.088+3.95*(x-.38)**2+1.25*(w-.17)**2)
      : y/p.legLength-(style===2 ? .418 : .49)+.3*(1-smoothstep(x,.13,.27));
    cuts[i]=Math.min(hem, collar, sleeve, y/p.legLength-.31);
  }
  const anchors=[], displacements=[], coords=[], seams=[], faces=[];
  const vertices=new Map(), count=position.count;
  const n=new T.Vector3();
  function vertex(a,b) {
    if (a>b) [a,b]=[b,a];
    if (cuts[a]===0) b=a;
    if (cuts[b]===0) a=b;
    const key=a*count+b;
    if (vertices.has(key)) return vertices.get(key);
    const index=anchors.length/3;
    vertices.set(key,index);
    const f=a===b ? 0 : cuts[a]/(cuts[a]-cuts[b]);
    const x=lerp(position.getX(a),position.getX(b),f);
    const y=lerp(position.getY(a),position.getY(b),f);
    const z=lerp(position.getZ(a),position.getZ(b),f);
    n.set(lerp(normal.getX(a),normal.getX(b),f),
          lerp(normal.getY(a),normal.getY(b),f),
          lerp(normal.getZ(a),normal.getZ(b),f)).normalize();
    const v=(y-rig.offset-.82)/height, w=z/p.bodyWeight;
    const edge=a===b ? cuts[a] : 0;
    const angle=Math.atan2(w,v);
    const rib=bell((edge-.014)/.015);
    const creases=.003*Math.cos(x*41+Math.sin(angle*4)*1.6)
      +.005*Math.sin(x*23+angle*3+1.5*Math.cos(5*angle));
    const gather=.008*bell((edge-.071)/.023)-.005*bell((edge-.102)/.018);
    let loft=(style===2 ? .037 : .026)+.013*rib+gather+creases*smoothstep(edge,0,.072);
    // A folded hood with an inset opening and raised, rolled lip.
    const hood=Math.hypot((x-.192)*.94,w)-.249+Math.max(0,.173-v)*2;
    if (style===2) {
      const opening=Math.hypot((x-.314)*1.43,w)-.194;
      loft+=smoothstep(-hood,-.037,.064)*(.059+.021*bell((hood+.033)/.046)
        +.031*bell(opening/.04)-.034*smoothstep(-opening,0,.083));
      loft+=.034*bell((edge-.056)/.05)*smoothstep(x,.18,.42)*smoothstep(v,-.2,.036);
      loft*=.66+.34*smoothstep(edge,0,.086);
    }
    anchors.push(x,y,z);
    displacements.push(n.x*loft,n.y*loft,n.z*loft);
    coords.push(x,v,w);
    seams.push(edge,hood);
    return index;
  }
  const lining=new Map();
  function inside(a) {
    if (lining.has(a)) return lining.get(a);
    const i=anchors.length/3;
    lining.set(a,i);
    for(let d=0;d<3;d++){
      anchors.push(anchors[a*3+d]);
      displacements.push(-displacements[a*3+d]*.14);
      coords.push(coords[a*3+d]);
    }
    seams.push(-.024,1);
    return i;
  }
  // Reuse intersections on shared edges. Stitch the outer rim back into
  // the body to close the gap even when seen from below in a jump.
  const idx=skin.index.array;
  for (let i=0;i<idx.length;i+=3) {
    const polygon=[];
    let enter,exit;
    for(let j=0;j<3;j++){
      const a=idx[i+j],b=idx[i+(j+1)%3];
      if(cuts[a]>=0) polygon.push(vertex(a,a));
      if((cuts[a]>=0)!==(cuts[b]>=0)){
        const intersection=vertex(a,b);
        if(cuts[a]<0) enter=intersection;
        else exit=intersection;
        polygon.push(intersection);
      }
    }
    for(let j=2;j<polygon.length;j++) faces.push(polygon[0],polygon[j-1],polygon[j]);
    if(enter!==undefined) faces.push(enter,exit,inside(exit),enter,inside(exit),inside(enter));
  }
  const cloth=new T.BufferGeometry();
  const points=new T.Float32BufferAttribute(anchors,3);
  cloth.setAttribute('position',points);
  cloth.setAttribute('pattern',new T.Float32BufferAttribute(coords,3));
  cloth.setAttribute('seam',new T.Float32BufferAttribute(seams,2));
  cloth.setIndex(faces);
  // Relax the displacement field to bridge small crevices along the
  // shoulder. Keep the lining separate so the rounded trim stays raised.
  const sum=new Float32Array(anchors.length), countAt=new Uint16Array(points.count);
  for(let pass=0;pass<2;pass++){
    sum.fill(0);countAt.fill(0);
    for(let f=0;f<faces.length;f+=3)for(let d=0;d<3;d++){
      const a=faces[f+d],b=faces[f+(d+1)%3];
      if(seams[a*2]<0 || seams[b*2]<0) continue;
      for(let c=0;c<3;c++) sum[a*3+c]+=displacements[b*3+c];
      countAt[a]++;
    }
    for(let i=0;i<displacements.length;i++){
      const count=countAt[Math.floor(i/3)];
      if(count) displacements[i]=lerp(displacements[i],sum[i]/count,.54);
    }
  }
  // Bind before adding thickness so the folds share the skin's weights.
  rig.bind(cloth);
  for(let i=0;i<points.array.length;i++) points.array[i]+=displacements[i];
  cloth.computeVertexNormals();
  return cloth;
}

// Keep the motifs in fabric coordinates. Derivative filtering softens
// embroidery and fades the fine knit as the camera pulls back.
function fabric(style) {
  const mat=new T.MeshStandardMaterial({roughness:.94,side:T.DoubleSide});
  mat.customProgramCacheKey=()=> 'reasy-knitted-fabric';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.shirt=style;
    const varying='varying vec3 vPattern; varying vec2 vSeam;\n';
    shader.vertexShader=varying+'attribute vec3 pattern; attribute vec2 seam;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vPattern=pattern;
        vSeam=seam;
      `);
    shader.fragmentShader=varying+`
      uniform int shirt;
      float edgeMask(float distanceToEdge) {
        float width=max(.00075,.58*fwidth(distanceToEdge));
        return 1.-smoothstep(-width,width,distanceToEdge);
      }
      float paw(vec2 p) {
        p.x=abs(p.x);
        float pad=length(vec2(p.x-.019,p.y+.04+.27*p.x))-.039;
        float toe=length(p-vec2(.027,.059))-.021;
        float outer=length(p-vec2(.072,.023))-.0185;
        return min(min(pad,length(p*vec2(1.,.86)+vec2(0.,.028))-.043),min(toe,outer));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float x=vPattern.x, y=vPattern.y, z=abs(vPattern.z);
      float edge=vSeam.x;
      vec3 cream=vec3(.91,.762,.54);
      vec3 yarn=vec3(.142,.275,.37);
      vec2 mark=vec2(x-.045,y-.016);
      if(shirt==1) {
        float d=paw(mark);
        yarn*=1.-.24*edgeMask(d-.006);
        yarn=mix(yarn,cream,edgeMask(d));
      } else if(shirt==2) {
        yarn=vec3(.254,.36,.191);
        float opening=length(vec2((x-.314)*1.43,z))-.194;
        float hood=edgeMask(vSeam.y+.012);
        yarn*=1.-.55*hood*edgeMask(opening);
        yarn=mix(yarn,cream,.84*hood*edgeMask(abs(opening)-.012));
        float cord=abs(z-.102-.009*sin(26.*y))-.012;
        float knot=length(vec2(z-.106,y+.138))-.024;
        float ties=min(max(cord,-y-.14),knot);
        float pocket=abs(max(abs(y+.229)-.063,z-.14+.37*(y+.20)))-.004;
        float front=smoothstep(.54,.61,x);
        yarn*=1.-front*(.22*edgeMask(pocket)+.35*edgeMask(ties-.007));
        yarn=mix(yarn,cream,front*edgeMask(ties));
      } else {
        float back=.653-x-.182*smoothstep(.396,.596,x);
        float around=.5*(back+z+sqrt((back-z)*(back-z)+.004));
        float bands=cos(34.*around+.29*y);
        yarn=mix(vec3(.56,.141,.071),cream,edgeMask(-bands));
        // Five folded sectors form the central pentagon and the panels.
        float radius=length(mark);
        float a=mod(atan(mark.x,mark.y+.000001)+.62832,1.25664)-.62832;
        vec2 panel=radius*vec2(abs(sin(a)),cos(a));
        float black=min(panel.y-.026,max(.049-panel.y+.596*panel.x,panel.x-.023));
        float stitch=abs(.588*panel.y-.809*panel.x)-.0016;
        stitch=min(stitch,abs(panel.y-.063)-.0016);
        vec3 football=mix(cream,vec3(.076,.051,.043),edgeMask(min(black,stitch)));
        yarn=mix(yarn,vec3(.095,.056,.036),edgeMask(radius-.094));
        yarn=mix(yarn,football,edgeMask(radius-.083));
      }
      float cuff=edgeMask(edge-.034);
      float grain=(x+y*.48+z*.67)*537.;
      float knit=cos(grain)*cos((z-y)*359.)*(1.-smoothstep(.4,3.2,fwidth(grain)));
      yarn=mix(yarn,cream,cuff);
      yarn*=1.+knit*(.075+.098*cuff)-.23*edgeMask(abs(edge-.038)-.0025)
              -.245*edgeMask(edge+.002);
      diffuseColor.rgb*=yarn;
    `);
  };
  return mat;
}

export function createWardrobe(root,body,rig,profile,coat) {
  let garment;
  const style={value:0};
  return function equip(id) {
    const next=Object.hasOwn(styles,id)?styles[id]:0;
    if (style.value===next) return;
    style.value=next;
    coat.dress(Boolean(next));
    if (!next) {
      if (garment) garment.visible=false;
      return;
    }
    const geometry=tailor(body.geometry||body,rig,profile,next);
    if (garment) {
      garment.geometry.dispose();
      garment.geometry=geometry;
    } else {
      garment=new T.SkinnedMesh(geometry,fabric(style));
      garment.bind(rig.skeleton,new T.Matrix4());
      garment.frustumCulled=false;
      garment.receiveShadow=true;
      garment.castShadow=true;
      root.add(garment);
    }
    garment.name='cat-'+id;
    garment.visible=true;
  };
}
