// Reproducible authoring tools. Coordinates in metres. Bake per-vertex tint and
// contact shading, then batch parts per finish while preserving animation pivots.
import fs from 'node:fs';
import * as T from '../../public/vendor/three/three.module.min.js';
import {RoundedBoxGeometry} from '../../public/vendor/three/RoundedBoxGeometry.js';
export const root='reasy-world/',pi=Math.PI, V=(...a)=>new T.Vector3(...a);
const src=fs.readFileSync(root+'assets/buildings/scanning-zone.glb');
const n=src.readUInt32LE(12),json=JSON.parse(src.toString('utf8',20,20+n));
const textures=json.images.map(({bufferView})=>{
  const {byteOffset,byteLength}=json.bufferViews[bufferView];
  return src.subarray(28+n+byteOffset,28+n+byteOffset+byteLength);
});
let seed=891;
export function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
export const pick=a=>a[Math.floor(rand()*a.length)];
const cache=new Map(),batches=new Map();
let transform=new T.Matrix4(),section='Structure';
const geometry=(key,create)=>{if(!cache.has(key))cache.set(key,create());return cache.get(key)};
export function group(x,y,z,angle,fn){
  const before=transform;
  transform=before.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x,y,z));
  fn();transform=before;
}
export function part(name,fn){const old=section;section=name;fn();section=old}
export function shape(g,c,x=0,y=0,z=0,scale=[1,1,1],rot=[0,0,0],finish='paint'){
  const key=section+'/'+finish;
  if(!batches.has(key)) batches.set(key,{p:[],n:[],uv:[],colors:[],indices:[],seen:new Map()});
  const {p,n,colors,indices,seen,uv}=batches.get(key);
  const q=rot.isQuaternion?rot:new T.Quaternion().setFromEuler(new T.Euler(...rot));
  const m=transform.clone().multiply(new T.Matrix4().compose(V(x,y,z),q,V(...scale)));
  const norm=new T.Matrix3().getNormalMatrix(m),color=new T.Color(c);
  const a=g.attributes,pt=V(),normal=V(),lookup=[];
  for(let i=0;i<a.position.count;i++){
    pt.fromBufferAttribute(a.position,i).applyMatrix4(m);
    normal.fromBufferAttribute(a.normal,i).applyNormalMatrix(norm);
    const k=(.87+.13*normal.y)*(.78+.22*Math.min(1,Math.max(0,pt.y)*1.8));
    const rgb=color.toArray().map(v=>Math.round(255*Math.min(1,v*k)));
    const coords=pt.toArray().map(v=>Math.round(v*10000)/10000),ns=normal.toArray().map(v=>Math.round(v*1000)/1000);
    const tex=finish==='wood'||finish==='stone'?[Math.abs(normal.x)>.65?pt.z:pt.x,Math.abs(normal.y)>.7?pt.z:pt.y].map(v=>Math.round(v*500)/1000):[];
    const id=[...coords,...ns,...rgb,...tex].join();
    if(!seen.has(id)){seen.set(id,p.length/3);p.push(...coords);n.push(...ns);colors.push(...rgb,255);uv.push(...tex)}
    lookup.push(seen.get(id));
  }
  for(const i of g.index?.array||lookup.keys())indices.push(lookup[i]);
}
export function box(c,x,y,z,w,h,d,r=0,rot=[0,0,0],f){
  const g=r?geometry([w,h,d,r].join(),()=>new RoundedBoxGeometry(w,h,d,1,r)):geometry('cube',()=>new T.BoxGeometry());
  shape(g,c,x,y,z,r?[1,1,1]:[w,h,d],rot,f);
}
export const ball=(c,x,y,z,w,h=w,d=w,l=0,f)=>shape(geometry('ico'+l,()=>new T.DodecahedronGeometry(1,l)),c,x,y,z,[w,h,d],undefined,f);
export function rod(c,a,b,r,r2=r,sides=10,f){
  const dir=V(...b).sub(V(...a)),mid=V(...a).lerp(V(...b),.5),length=dir.length();
  if(length<.0001)return;
  const g=geometry('pole'+[r2/r,sides],()=>new T.CylinderGeometry(r2/r,1,1,sides));
  shape(g,c,...mid.toArray(),[r,length,r],new T.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize()),f);
}
export const cyl=(c,x,y,z,r,h,t=r,s=16,f)=>rod(c,[x,y-h/2,z],[x,y+h/2,z],r,t,s,f);
export function ring(c,x,y,z,r,t,horiz=false,angle=2*pi,f){
  shape(geometry('arc'+[r,t,angle],()=>new T.TorusGeometry(r,t,6,angle===pi?14:28,angle)),c,x,y,z,undefined,[horiz?pi/2:0,0,0],f)
}
export function slab(c,points,z,d,f){
  const path=new T.Shape(points.map(p=>new T.Vector2(...p)));
  shape(new T.ExtrudeGeometry(path,{depth:d,bevelEnabled:false,curveSegments:10}),c,0,0,z,undefined,undefined,f);
}
export function save(name){
  const J={asset:{version:'2.0',generator:'Reasy World'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],buffers:[],bufferViews:[],accessors:[]};
  const chunks=[];let length=0;
  const add=data=>{
    const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength),pad=Buffer.alloc((4-b.length%4)%4);
    chunks.push(b,pad);const i=J.bufferViews.push({buffer:0,byteOffset:length,byteLength:b.length})-1;
    length+=b.length+pad.length;return i;
  };
  function acc(data,type,componentType=5126,extra={}){
    return J.accessors.push({bufferView:add(data),type,componentType,count:data.length/({VEC4:4,VEC3:3,VEC2:2}[type]||1),...extra})-1
  }
  for(const [key,{p,n,uv,colors,indices}] of batches){
    const [node,finish]=key.split('/');
    let mesh=J.nodes.find(o=>o.name===node)?.mesh;
    if(mesh===undefined){
      mesh=J.meshes.push({name:node,primitives:[]})-1;
      J.scenes[0].nodes.push(J.nodes.push({mesh,name:node})-1);
    }
    let material=J.materials.findIndex(m=>m.name===finish);
    if(material<0){
      const [roughnessFactor,metallicFactor]=({glass:[.14,.2],brass:[.34,.57],wood:[.69,0],stone:[.9,0]})[finish]||[.78,0];
      const pbr={roughnessFactor,metallicFactor},m={name:finish,pbrMetallicRoughness:pbr};
      if(uv.length){
        const image=(J.images??=[]).push({bufferView:add(textures[finish==='wood'?1:0]),mimeType:'image/png',name:finish})-1;
        pbr.baseColorTexture={index:(J.textures??=[]).push({source:image})-1};
      }
      if(finish==='glass'){m.alphaMode='BLEND';pbr.baseColorFactor=[1,1,1,.36];m.doubleSided=true}
      if(finish==='light')m.emissiveFactor=[.67,.31,.055];
      material=J.materials.push(m)-1;
    }
    const positions=new Float32Array(p),bounds=new T.Box3().setFromArray(positions);
    const attributes={POSITION:acc(positions,'VEC3',5126,{min:bounds.min.toArray(),max:bounds.max.toArray()}),
      NORMAL:acc(new Float32Array(n),'VEC3'),COLOR_0:acc(new Uint8Array(colors),'VEC4',5121,{normalized:true})};
    if(uv.length)attributes.TEXCOORD_0=acc(new Float32Array(uv),'VEC2');
    const wide=p.length/3>65535;
    J.meshes[mesh].primitives.push({attributes,material,indices:acc(wide?new Uint32Array(indices):new Uint16Array(indices),'SCALAR',wide?5125:5123)});
  }
  J.buffers.push({byteLength:length});
  const j=Buffer.from(JSON.stringify(J)),s=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
  const header=new Uint32Array([0x46546c67,2,28+s.length+length,s.length,0x4e4f534a]);
  const path=root+'assets/'+name+'.glb';
  fs.mkdirSync(path.slice(0,path.lastIndexOf('/')),{recursive:true});
  fs.writeFileSync(path,Buffer.concat([Buffer.from(header.buffer),s,Buffer.from(new Uint32Array([length,0x004e4942]).buffer),...chunks]));
  batches.clear();
}
