import * as T from './vendor/three/three.module.min.js';

const {smoothstep,lerp,clamp}=T.MathUtils;
const V=T.Vector3;
const sq=x=>x*x;
const blend=(a,b,k)=>Math.min(a,b)-sq(Math.max(k-Math.abs(a-b),0))/(4*k);

// Profiles describe the cross-sections of muscle groups, in bind space.
// Interpolate each measure separately, keeping the endpoints inside the grid.
function sections(rows, index){
  const u=clamp(index,rows[0][0],rows.at(-1)[0]);
  const j=rows.findIndex((row,i)=>i>0&&row[0]>=u);
  const a=rows[j-1],b=rows[j],d=b[0]-a[0],t=(u-a[0])/d;
  const prev=rows[Math.max(0,j-2)],next=rows[Math.min(rows.length-1,j+1)];
  return a.slice(1).map((start,i)=>{
    const k=i+1,delta=b[k]-start;
    const m0=(b[k]-prev[k])*d/(b[0]-prev[0]);
    const m1=(next[k]-start)*d/(next[0]-a[0]);
    return start+t*(m0+t*(3*delta-2*m0-m1+t*(m0+m1-2*delta)));
  });
}

function foot(x,y,z,cx,paw){
  const px=(x-cx)/paw,py=y/paw,pz=z/paw;
  const pad=(xx,yy,zz,rx,ry,rz)=>(Math.sqrt(sq((px-xx)/rx)+sq((py-yy)/ry)+sq((pz-zz)/rz))-1)*ry;
  let value=pad(.016,.083,0,.125,.078,.095);
  for(const toe of [-1.5,-.5,.5,1.5]){
    value=blend(value,pad(.121-.014*toe*toe,.055,toe*.046,.065,.048,.032),.012);
  }
  return value*paw;
}

function anatomy(profile,step,nx,ny){
  const weight=profile.bodyWeight, leg=profile.legLength, height=leg*.78, offset=height-.78;
  const hipWidth=.18*weight,shoulderWidth=.153*weight;
  const torso=[
    [-.886,.793,.001,.001],[-.85,.793,.136,.133],[-.757,.80,.242,.226],
    [-.60,.82,.324,.296],[-.46,.84,.331,.312],[-.23,.833,.304,.288],
    [.01,.807,.319,.299],[.238,.809,.335,.314],[.39,.835,.349,.312],
    [.526,.823,.31,.256],[.657,.83,.196,.176],[.716,.864,.012,.012]
  ];
  const fore=[
    [.018,.486,.035,.04],[.085,.463,.082,.079],[.177,.45,.073,.074],[.31,.437,.081,.079],
    [.465,.382,.097,.09],[.559,.362,.108,.104],[.70,.418,.133,.119],
    [.842,.45,.156,.138],[.95,.426,.114,.077],[1.01,.412,.002,.002]
  ];
  const hind=[
    [.015,-.514,.038,.029],[.098,-.540,.083,.078],[.235,-.613,.081,.072],
    [.315,-.576,.112,.092],[.429,-.482,.147,.119],[.553,-.449,.183,.145],
    [.665,-.481,.226,.154],[.78,-.54,.228,.155],[.949,-.53,.158,.103],[1.035,-.505,.005,.005]
  ];
  const neck=[
    [.65,.39,.096,.104],[.775,.41,.241,.232],[.906,.453,.245,.241],
    [1.027,.52,.217,.215],[1.12,.592,.197,.192],[1.24,.639,.121,.139],[1.30,.63,.011,.01]
  ];
  const y0=-.065;
  const cross=Array.from({length:nx},(_,i)=>sections(torso,-1.025+i*step));
  const slices=Array.from({length:ny},(_,j)=>{
    const y=y0+j*step;
    return [sections(fore,y/leg),sections(hind,y/leg),sections(neck,y-offset)];
  });
  function distance(i,j,x,y,z){
    const az=Math.abs(z);
    const [cy,h,w]=cross[i];
    const [front,back,throat]=slices[j];
    const depth=weight*(1+.045*Math.cos(4*x));
    const dy=(y-cy-offset)/(1+(weight-1)*.71);
    const d=Math.sqrt(sq(dy)+sq(az/depth*h/Math.max(w,.005)))-h;
    let shape=Math.max(d,-.886-x,x-.716);
    if(x>.04&&y>.61+offset){
      const [cx,rx,rz]=throat;
      const width=1+(weight-1)*.42;
      const neckDist=Math.sqrt(sq(x-cx)+sq(az*rx/(width*rz)))-rx*width;
      shape=blend(shape,Math.max(neckDist,y-1.3-offset,.65+offset-y),.108);
    }
    if(y<1.06*leg){
      const isFront=x>0;
      const [cx,rx,rz]=isFront?front:back;
      const side=az-(isFront?shoulderWidth:hipWidth);
      const radiusScale=1+(weight-1)*.50;
      const limb=Math.sqrt(sq(x-cx)+sq(side*rx/Math.max(.005,rz)))-rx*radiusScale;
      const round=Math.max(limb,.033-y,y-1.038*leg);
      shape=blend(shape,round,.038+.072*smoothstep(y,.37,.74));
      if(y<.21 && Math.abs(x-cx)<.32){
        const paw=foot(x,y,side,isFront?.48:-.512,profile.pawSize);
        shape=blend(shape,paw,.03);
      }
    }
    return shape;
  }
  return {distance,y0};
}

// Surface nets generate a single connected skin, including the ankles and toes.
// Each cut cell contributes the centroid of its surface crossings.
export function bodyGeometry(profile,detail){
  const step=detail?.019:.025;
  const nx=Math.ceil(1.97/step),ny=Math.ceil(1.62/step),nz=Math.ceil(1.22/step);
  const {distance,y0}=anatomy(profile,step,nx,ny);
  const field=new Float32Array(nx*ny*nz),ids=new Int32Array(field.length);
  const plane=nx*ny,axis=[1,nx,plane],points=[],faces=[];
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    field[k*plane+j*nx+i]=distance(i,j,-1.025+i*step,y0+j*step,-.61+k*step);
  }
  const offsets=[0,1,nx,nx+1,plane,plane+1,plane+nx,plane+nx+1];
  const edges=[];
  for(let corner=0;corner<8;corner++)for(let d=0;d<3;d++){
    const bit=1<<d;
    if(!(corner&bit))edges.push([corner,corner|bit,d]);
  }
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const origin=k*plane+j*nx+i;
    const inside=field[origin]<0;
    let changed=false;
    for(let m=1;m<8;m++){
      if((field[origin+offsets[m]]<0)!==inside){changed=true;break;}
    }
    if(!changed)continue;
    let n=0,x=0,y=0,z=0;
    for(const [a,b,d] of edges){
      const u=field[origin+offsets[a]],v=field[origin+offsets[b]];
      if((u<0)===(v<0))continue;
      const t=u/(u-v);
      x+=(a&1)+(d===0?t:0);
      y+=((a>>1)&1)+(d===1?t:0);
      z+=((a>>2)&1)+(d===2?t:0);
      n++;
    }
    const vertex=points.length/3;
    ids[origin]=vertex;
    points.push(-1.025+step*(i+x/n),y0+step*(j+y/n),-.61+step*(k+z/n));
    for(let d=0;d<3;d++){
      if(inside===(field[origin+axis[d]]<0))continue;
      const u=axis[(d+1)%3],v=axis[(d+2)%3];
      const a=ids[origin-u],b=ids[origin-u-v],c=ids[origin-v];
      if(inside)faces.push(vertex,a,b,vertex,b,c);
      else faces.push(vertex,c,b,vertex,b,a);
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setIndex(faces);
  const pos=new T.Float32BufferAttribute(points,3);
  mesh.setAttribute('position',pos);
  // Relax the contours to remove voxel aliasing along fur and limb boundaries.
  const sum=new Float32Array(pos.array.length),n=new Uint16Array(pos.count);
  for(let pass=0;pass<4;pass++){
    sum.fill(0);n.fill(0);
    for(let t=0;t<faces.length;t+=3)for(let corner=0;corner<3;corner++){
      const i=faces[t+corner],j=faces[t+(corner+1)%3];
      for(let d=0;d<3;d++)sum[i*3+d]+=pos.array[j*3+d];
      n[i]++;
    }
    for(let i=0;i<pos.array.length;i++)pos.array[i]=lerp(pos.array[i],sum[i]/Math.max(n[Math.floor(i/3)],1),.48);
  }
  const uv=new Float32Array(pos.count*2);
  for(let i=0;i<pos.count;i++){
    uv[i*2]=(pos.getX(i)+1)/2;
    uv[i*2+1]=Math.atan2(pos.getZ(i),pos.getY(i)-.8)/(2*Math.PI)+.5;
  }
  mesh.setAttribute('uv',new T.BufferAttribute(uv,2));
  mesh.computeVertexNormals();
  return mesh;
}

const labels=['pelvis','spine','chest','throat','skull'];
const limbName=(front,side)=>(front?'fore':'hind')+(side>0?'Right':'Left');
export function rig(profile){
  const height=profile.legLength,offset=.78*(height-1);
  const bones=[],base=[],limbs=[];
  function bone(name,x,y,z,parent=null){
    const joint=new T.Bone();
    joint.name=name;
    const point=new V(x,y,z);
    joint.position.copy(point);
    if(parent!==null){bones[parent].add(joint);joint.position.sub(base[parent]);}
    base.push(point);bones.push(joint);return bones.length-1;
  }
  const pivot=bone('root',0,0,0);
  const spine=[[-.53,.81],[-.09,.83],[.405,.82],[.515,1.016],[.67,1.145]];
  spine.forEach(([x,y],i)=>bone(labels[i],x,y+offset,0,i));
  for(const front of [true,false])for(const side of [-1,1]){
    const z=side*(front?.153:.18)*profile.bodyWeight;
    const joints=front?[[.435,.801],[.373,.517],[.449,.181],[.48,.077]]:[[-.53,.806],[-.419,.526],[-.611,.241],[-.512,.077]];
    let parent=front?3:1;
    const indices=joints.map(([x,y],i)=>{
      parent=bone(limbName(front,side)+i,x,y*(i===3?1:height),z,parent);
      return parent;
    });
    limbs.push({front,side,indices});
  }
  const tailStart=bones.length;
  let tailParent=1;
  for(let i=0;i<=12;i++)tailParent=bone('tail'+i,-.742-profile.tailLength*i/12,.854+offset,0,tailParent);
  const skeleton=new T.Skeleton(bones);
  bones[pivot].updateMatrixWorld(true);skeleton.calculateInverses();
  function weights(x,y,z){
    const normalizedY=y/height;
    const a=smoothstep(x,-.61,-.06),b=smoothstep(x,-.04,.45);
    const chest=smoothstep(x,.175,.488);
    const neck=smoothstep(y-offset,.87,1.17)*chest;
    const head=smoothstep(x,.395,.74)*smoothstep(y-offset,.914,1.196);
    const front=x>0;
    const leg=limbs[(front?0:2)+(z>0?1:0)].indices;
    const edge=(front?.37:.41)+.31*smoothstep(Math.abs(z),.018,.16);
    // Taper limb influence at the flank and inner armpit. Vertices on the
    // midline of the belly must never follow one of two opposing strides.
    const lateral=smoothstep(Math.abs(z),.005,.092*profile.bodyWeight);
    const span=smoothstep(Math.abs(x),.12,front?.344:.386);
    const legFactor=(1-smoothstep(normalizedY,edge-.14,edge+.15))
      *lerp(1,lateral*span,smoothstep(normalizedY,.22,.475));
    const main=1-legFactor,back=main*(1-neck);
    const hock=front?.18:.241,elbow=front?.515:.526;
    const ankleBlend=smoothstep(normalizedY,.085,hock+.026);
    const kneeBlend=smoothstep(normalizedY,hock-.052,elbow-.085);
    const hipBlend=smoothstep(normalizedY,elbow-.10,elbow+.071);
    const mix=[
      [1,back*(1-a)],[2,back*a*(1-b)],[3,back*b],[4,main*neck*(1-head)],[5,main*neck*head],
      [leg[0],legFactor*hipBlend],[leg[1],legFactor*(1-hipBlend)*kneeBlend],
      [leg[2],legFactor*(1-kneeBlend)*ankleBlend],[leg[3],legFactor*(1-ankleBlend)]
    ];
    mix.sort((p,q)=>q[1]-p[1]);
    return mix.slice(0,4);
  }
  function bind(geometry,isTail=false){
    const pos=geometry.attributes.position;
    const indices=new Uint16Array(pos.count*4),amounts=new Float32Array(pos.count*4);
    for(let i=0;i<pos.count;i++){
      if(isTail){
        const segment=geometry.attributes.uv.getX(i)*12;
        const index=Math.min(11,Math.floor(segment));
        indices[i*4]=tailStart+index;indices[i*4+1]=tailStart+index+1;
        amounts[i*4]=1-(segment-index);amounts[i*4+1]=segment-index;
      }else{
        const jointWeights=weights(pos.getX(i),pos.getY(i),pos.getZ(i));
        const total=jointWeights.reduce((sum,pair)=>sum+pair[1],0);
        jointWeights.forEach(([index,weight],j)=>{indices[4*i+j]=index;amounts[4*i+j]=weight/total;});
      }
    }
    geometry.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
    geometry.setAttribute('skinWeight',new T.BufferAttribute(amounts,4));
  }
  return {bones,base,limbs,tailStart,skeleton,bind,offset};
}

export function tailGeometry(profile,offset){
  const points=[],indices=[],uv=[];
  const rings=49,sides=24;
  for(let i=0;i<rings;i++){
    const u=i/(rings-1);
    const end=Math.sqrt(Math.max(.002,1-u**10));
    const radius=profile.tailThickness*(1-.29*u)*end;
    for(let j=0;j<sides;j++){
      const a=j*Math.PI*2/sides;
      points.push(-.742-u*profile.tailLength,.854+offset+Math.cos(a)*radius,Math.sin(a)*radius*.94);
      uv.push(u,j/sides);
      if(i>0){
        const prev=(i-1)*sides+j,next=(i-1)*sides+(j+1)%sides;
        indices.push(prev,prev+sides,next,next,prev+sides,next+sides);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  return geo;
}
