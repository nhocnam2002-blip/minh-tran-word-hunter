import * as T from './vendor/three/three.module.min.js';

const {lerp, smoothstep}=T.MathUtils;
const V=T.Vector3;
const ivory='#fff2df', charcoal='#29262a', ginger='#df9856';
const defaults={
  age:1, size:1, bodyWeight:1, headWidth:1, headHeight:1, faceWidth:1, muzzleLength:1,
  eyeSize:1, earSize:1, earShape:1, legLength:1, pawSize:1, tailLength:.98, tailThickness:.074,
  eyeColor:'#ae983e', noseColor:'#d88a80', padColor:'#b46f6d', coat:'solid', base:ivory,
  markings:charcoal, bib:ivory, furLength:1, density:1, furType:'short'
};
const breeds={
  cow:{coat:'cow',tailLength:.363,tailThickness:.071,eyeColor:'#9c9c44',eyeSize:.98,earSize:.96,headWidth:1.035},
  tiger:{coat:'tabby',base:ginger,markings:'#a65525',eyeColor:'#c47a24',age:.81,earSize:1.065,
    faceWidth:.98,muzzleLength:.97,eyeSize:1.035,bodyWeight:.96,tailLength:1.06,tailThickness:.077,legLength:1.035},
  chubby:{coat:'solid',base:'#837e7d',eyeColor:'#df952b',noseColor:'#554749',padColor:'#795c5e',bodyWeight:1.23,
    headWidth:1.11,faceWidth:1.1,headHeight:1.03,earSize:.89,earShape:.93,muzzleLength:.90,
    legLength:.964,pawSize:1.12,tailLength:.87,tailThickness:.097,furType:'dense',density:1.14,furLength:1.12}
};

export function catProfile(id,overrides={}){
  const p={...defaults,...breeds[id],...overrides,id};
  p.size*=.8+.2*Math.min(1,p.age);
  p.headWidth*=1+.08*(1-Math.min(1,p.age));
  if(p.furType==='long')p.furLength*=1.88;
  if(p.furType==='hairless')p.density=0;
  return p;
}

function randomStream(){
  let state=1871;
  return ()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296;};
}

function makePigment(p){
  const base=new T.Color(p.base), second=new T.Color(p.markings), white=new T.Color(p.bib), orange=new T.Color(ginger);
  const temp=new T.Color();
  return (kind,x,y,z,out)=>{
    const face=kind==='head',ear=kind==='ear',tail=kind==='tail',body=kind==='body';
    const width=Math.abs(z)/p.headWidth;
    const edge=.011*Math.sin(x*31+Math.cos(z*21)+y*24)+.006*Math.sin(68*z+41*y);
    const patch=Math.sin(x*6.63+y*5+z*3)+.62*Math.sin(y*12+x*7-z*4)+edge*5;
    const sock=body?1-smoothstep(y+edge,.31,.37):0;
    const muzzle=face?1-smoothstep(y+edge,-.136,-.074):0;
    const blaze=face?1-smoothstep(width+edge,.042,.075):0;
    const chest=body?smoothstep(x-.5*y+edge,.064,.17):0;
    out.copy(base);
    switch(p.coat){
      case 'solid':
        if(face&&p.id==='chubby'){
          const muzzleLight=(1-smoothstep(width,.058,.204))*smoothstep(x,.218,.321);
          out.lerp(white,.24*muzzleLight*(1-smoothstep(y,-.066,.059)));
        }
        break;
      case 'cow': {
        if(tail||ear)out.copy(second);
        else if(face){
          const stripe=(.048+.066*smoothstep(-y,-.02,.13)+.012*Math.sin(y*22))-.073*smoothstep(y,.133,.23);
          const mask=smoothstep(width+edge,stripe-.006,stripe+.008)
            *smoothstep(y+.15*width+edge,-.113,-.086);
          out.lerp(second,Math.max(mask,(1-smoothstep(x,-.03,.132))*smoothstep(y+edge,-.264,-.136)));
        }else{
          const middle=y-.82+.112*Math.sin(8*x+z*4)+.09*patch;
          const saddle=smoothstep(middle,-.04,.012);
          const shoulder=smoothstep(x+edge,.17,.33)*(1-smoothstep(x,.50,.68))*smoothstep(y+edge,.44,.56);
          const flank=1-smoothstep(((x+.56)/.24)**2+((y-.71)/.214)**2+edge*5,.84,1.12);
          out.lerp(second,Math.max(saddle,shoulder,flank)*(1-chest)*(1-sock));
        }
        break;
      }
      case 'tabby': {
        const phase=tail?x*33:face?Math.abs(z)*63+Math.sin(y*16+z)*1.93+edge*19:
          x*27+Math.sin(y*8+z*6)*1.85+edge*23+.54*Math.sin(10*x-9*y+z*7);
        const stripes=smoothstep(Math.cos(phase),.18,.94);
        const strength=face?.94*smoothstep(y,.026,.135)+.46*smoothstep(width,.17,.24)*(1-smoothstep(y,-.04,.04)):.7;
        out.lerp(second,stripes*strength);
        if(body)out.lerp(white,Math.max(chest,sock,1-smoothstep(y+edge,.55,.64)));
        if(face){
          const bars=smoothstep(Math.cos(y*109+width*14+edge*17),.14,.89)*smoothstep(width,.157,.234);
          out.lerp(second,.58*bars*(1-smoothstep(y,.033,.13)));
          out.lerp(white,Math.max(muzzle,blaze*smoothstep(x,.115,.19)*(1-smoothstep(y,.17,.29))));
        }
        if(tail)out.lerp(second,1-smoothstep(x,-.742-p.tailLength,-.63-p.tailLength));
        break;
      }
      case 'bicolor':
      case 'tuxedo':
        out.lerp(second,1-Math.max(muzzle,chest,sock,blaze*(p.coat==='bicolor'?1:0)));
        break;
      case 'colorpoint':
        out.lerp(second,tail||ear?1:face?smoothstep(x,.018,.295):1-smoothstep(y,.06,.52));
        break;
      case 'calico':
      case 'tortoiseshell':
        temp.copy(second).lerp(orange,smoothstep(patch+.5*Math.cos(x*24-z*9),-.1,.12));
        out.lerp(temp,p.coat==='tortoiseshell'?1:smoothstep(patch+y*.6,-.1,.2)*(1-sock));
        break;
      default:
        if(typeof p.coat==='function')p.coat({kind,x,y,z},out);
    }
    const ambient=body?.76+.24*smoothstep(y,.24,.94):.94+.06*Math.sin(y*5);
    return out.multiplyScalar(ambient*(1+edge*2));
  };
}

function coatMaterial(hair,uniforms){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,
    side:hair?T.DoubleSide:T.FrontSide});
  material.customProgramCacheKey=()=>hair?'combed-coat':'soft-undercoat';
  material.onBeforeCompile=shader=>{
    shader.uniforms.coatTime=uniforms.time;
    shader.uniforms.coatMotion=uniforms.motion;
    shader.uniforms.garment=uniforms.garment;
    if(hair){
      // Both faces of a hair ribbon follow the skin's outward normal.
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n normal *= faceDirection;');
      shader.vertexShader='attribute vec3 fiber; uniform float coatTime, coatMotion, garment;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float tucked = step(0.5, garment) * step(0.5, fiber.y);
        transformed += normal * (fiber.x * (0.13 + coatMotion) * 0.083 * sin(coatTime * 4. + position.x * 8. + fiber.z * .8) - tucked * .095);
      `);
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float grazing = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.);
      outgoingLight += (0.12 * diffuseColor.rgb + vec3(.018, .017, .016)) * grazing;
      #include <opaque_fragment>
    `);
  };
  return material;
}

// Combed tapered ribbons share the skin weights of their roots. Draw order is
// deliberately interleaved so reducing the budget preserves an even silhouette.
export function createCoat(profile,skeleton,mobile){
  const pigment=makePigment(profile),random=randomStream();
  const uniforms={time:{value:0},motion:{value:0},garment:{value:0}};
  const undercoat=coatMaterial(false,uniforms),hair=coatMaterial(true,uniforms);
  const fields=[];
  function attach(parent,geometry,material){
    const mesh=geometry.attributes.skinIndex?new T.SkinnedMesh(geometry,material):new T.Mesh(geometry,material);
    if(mesh.isSkinnedMesh){
      mesh.bind(skeleton,new T.Matrix4());mesh.frustumCulled=false;
    }
    mesh.castShadow=material!==hair;
    mesh.receiveShadow=true;
    if(material===hair)mesh.raycast=()=>{};
    parent.add(mesh);return mesh;
  }
  function addFur(parent,geometry,kind,{length,count}){
    const {position,normal,skinIndex,skinWeight}=geometry.attributes;
    const colors=new Float32Array(position.count*3),color=new T.Color();
    for(let i=0;i<position.count;i++){
      pigment(kind,position.getX(i),position.getY(i),position.getZ(i),color).toArray(colors,i*3);
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    const surface=attach(parent,geometry,undercoat);
    const total=Math.round(count*profile.density*(mobile?.53:1));
    if(!total)return surface;
    const index=geometry.index?.array;
    const triangles=(index?.length??position.count)/3;
    const prefix=new Float32Array(triangles);
    const a=new V(),b=new V(),c=new V(),root=new V(),n=new V(),comb=new V(),lateral=new V();
    let area=0;
    for(let i=0;i<triangles;i++){
      a.fromBufferAttribute(position,index?index[i*3]:i*3);
      b.fromBufferAttribute(position,index?index[i*3+1]:i*3+1);
      c.fromBufferAttribute(position,index?index[i*3+2]:i*3+2);
      area+=b.sub(a).cross(c.sub(a)).length();
      prefix[i]=area;
    }
    const points=new Float32Array(total*15),normals=new Float32Array(total*15);
    const hues=new Float32Array(total*15),fiber=new Float32Array(total*15);
    const joints=skinIndex?new Uint16Array(total*20):null;
    const weights=skinIndex?new Float32Array(total*20):null;
    const faces=new (total*5<65535?Uint16Array:Uint32Array)(total*9);
    const tip=new V(),stroke=new V(),face=kind==='head',body=kind==='body';
    for(let strand=0;strand<total;strand++){
      const target=random()*area;
      let lo=0,hi=triangles-1;
      while(lo<hi){const mid=(lo+hi)>>1;if(prefix[mid]<target)lo=mid+1;else hi=mid;}
      const i=index?index[lo*3]:lo*3,j=index?index[lo*3+1]:lo*3+1,k=index?index[lo*3+2]:lo*3+2;
      const u=Math.sqrt(random()),v=random()*u;
      root.fromBufferAttribute(position,i).multiplyScalar(1-u)
        .addScaledVector(b.fromBufferAttribute(position,j),u-v).addScaledVector(c.fromBufferAttribute(position,k),v);
      n.fromBufferAttribute(normal,i).multiplyScalar(1-u)
        .addScaledVector(b.fromBufferAttribute(normal,j),u-v).addScaledVector(c.fromBufferAttribute(normal,k),v).normalize();
      const {x,y,z}=root;
      const layer=random(),fluff=layer<.48;
      const variety=fluff?.57:layer<.94?1:1.44;
      let extent=length*profile.furLength*variety*(.69+.55*random());
      if(body){
        const leg=1-smoothstep(y,.17,.57);
        extent*=lerp(1.15,.37,leg)*(1+.32*smoothstep(x,.16,.58))*smoothstep(y,.024,.057);
        comb.set(-.88+leg*.95,-.37-leg*.75,Math.sin(x*13+y*7)*.08);
        if(x>.46&&y>.68)comb.set(-.30,-1,z*.55);
      }else if(face){
        const eye=(Math.abs(z)-.143*profile.faceWidth*profile.headWidth)**2/.011+(y-.025)**2/.006;
        extent*=1+.80*smoothstep(Math.abs(z),.165,.34)*(1-smoothstep(y,.026,.13));
        if(x>.16)extent*=smoothstep(eye,.78,1.7)*(1-.69*smoothstep(x,.26,.37));
        comb.set(-.68,y>.09?.32:-.39,z*2.7);
      }else if(kind==='ear')comb.set(-.21,.89,z);
      else {
        comb.set(-1,-.09,0);
        if(profile.id==='cow')extent*=.74+.63*smoothstep(-x,.99,1.09);
      }
      comb.addScaledVector(n,-comb.dot(n)).normalize();
      lateral.crossVectors(n,comb).normalize();
      const curl=profile.furType==='curly'?Math.cos(x*96+y*62)*.43:0;
      const tilt=(random()-.5)*.35+curl;
      const rise=(fluff?.66:.48)+random()*.13;
      const breadth=(face?.00145:.00225)*(.68+.67*random())*(mobile?1.25:1);
      const coatZone=body&&x>-.40&&x+.46*(y-.82)<.80&&y>.39&&y<1.24?1:0;
      pigment(kind,x,y,z,color);
      const variation=.80+random()*.43;
      const base=strand*5;
      // Parallel transport of each ribbon via the same bone palette as its skin.
      const source=1-u>Math.max(u-v,v)?i:u-v>v?j:k;
      for(let corner=0;corner<5;corner++){
        const t=corner<2?0:corner<4?.52:1;
        const w=corner===4?0:(corner%2?1:-1)*(1-t*.78)*breadth;
        tip.copy(root).addScaledVector(n,extent*rise*t*(1.36-.45*t)-.001)
          .addScaledVector(comb,t*extent*.89).addScaledVector(lateral,w+tilt*extent*t*t);
        stroke.copy(n).addScaledVector(comb,-.14*t).normalize();
        const p=(base+corner)*3;
        tip.toArray(points,p);stroke.toArray(normals,p);
        const shade=variation*(.78+.43*t);
        hues[p]=color.r*shade;hues[p+1]=color.g*shade;hues[p+2]=color.b*shade;
        fiber[p]=t*extent;fiber[p+1]=coatZone;fiber[p+2]=tilt;
        if(joints)for(let d=0;d<4;d++){
          joints[(base+corner)*4+d]=skinIndex.array[source*4+d];
          weights[(base+corner)*4+d]=skinWeight.array[source*4+d];
        }
      }
      faces.set([base,base+1,base+2,base+2,base+1,base+3,base+2,base+3,base+4],strand*9);
    }
    const fur=new T.BufferGeometry();
    fur.setIndex(new T.BufferAttribute(faces,1));
    for(const [id,array] of Object.entries({position:points,normal:normals,color:hues,fiber}))fur.setAttribute(id,new T.BufferAttribute(array,3));
    if(joints){
      fur.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
      fur.setAttribute('skinIndex',new T.BufferAttribute(joints,4));
    }
    fields.push(fur);
    attach(parent,fur,hair);
    return surface;
  }
  return {
    addFur,
    move(time,motion){uniforms.time.value=time;uniforms.motion.value=motion;},
    dress(active){uniforms.garment.value=active?1:0;},
    detail(high){
      for(const geometry of fields){
        const size=geometry.index.count;
        geometry.setDrawRange(0,high?size:Math.floor(size*.40/9)*9);
      }
    }
  };
}
