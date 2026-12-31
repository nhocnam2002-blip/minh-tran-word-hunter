import * as T from '../../vendor/three/three.module.min.js';
import {wind,water} from '../shaders/water.js';
const pi=Math.PI,sin=Math.sin,cos=Math.cos,V=(x,y,z)=>new T.Vector3(x,y,z);
export function landscape(world,config,clock,assets,quality){
  let seed=config.seed;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296,choose=a=>a[Math.floor(rand()*a.length)];
  const props=new Map(),temp=new T.Object3D(),updates=[],shadows=[];
  function place(id,x,z,yaw=0,size=1,y=0){
    const list=props.get(id)||[];
    list.push({x,z,y,yaw,size});props.set(id,list);
  }
  for(const p of config.props)place(...p);
  const {river}=config;
  function coast(x,z){
    const shore=21*(1-Math.pow(Math.pow(Math.abs(x)/27.6,4)+Math.pow(Math.abs(z)/20.7,4),.25))
      +.32*sin(z*1.37)+.33*cos(x*1.27+z*.7)+.31*sin(x*.63+z);
    const channel=Math.hypot(x-river.x-.2*sin(z*.83),Math.min(0,z-river.source))-river.width-.14*cos(z);
    return Math.min(shore,channel);
  }
  function ground(x,z){
    const d=coast(x,z);
    if(d<.18)return Math.max(-2.4,(d-.18)*1.81);
    const hills=Math.max(0,Math.min(2,(Math.abs(x)-23.74)*.56),(-z-16.13)*.45);
    return Math.min(1,(d-.18)*.61)*hills*(.68+.31*sin(x*.59+z*.74));
  }
  function surface(sea){
    // Concentrate water vertices at the shore, use a sparse grid out to the horizon.
    const span=sea?190:61,n=sea?124:192,g=new T.PlaneGeometry(span,span,n,n);
    const previousSeed=seed;
    g.rotateX(-pi/2);
    const color=[],depth=[],p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      if(sea){
        const warp=v=>v*.36+Math.pow(v/95,9)*60.8;
        p.setX(i,warp(p.getX(i)));p.setZ(i,warp(p.getZ(i)));
      }
      const x=p.getX(i),z=p.getZ(i),d=coast(x,z),h=ground(x,z);
      p.setY(i,sea?-.68:h);
      depth.push(-d);
      if(sea)continue;
      const v=.55+.18*sin(z*.81+x*.86)+.12*cos(x*1.51-z*.93)+.14*sin(z*1.86)+rand()*.14;
      const c=new T.Color(0x6da636).lerp(new T.Color(0xcadf58),v);
      if(d<.45)c.lerp(new T.Color(0xdeaf70),Math.min(1,(.45-d)*2.8));
      color.push(...c.toArray());
    }
    g.setAttribute('shore',new T.Float32BufferAttribute(depth,1));
    if(!sea){g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.computeVertexNormals()}
    // Keep prop placement independent of the terrain tessellation.
    seed=previousSeed;

    const mesh=new T.Mesh(g,sea?water(clock):new T.MeshStandardMaterial({vertexColors:true,roughness:1}));
    if(sea)mesh.material.uniforms.channel.value.set(river.x,river.source,river.width,21);
    mesh.receiveShadow=!sea;world.add(mesh);
  }
  surface(false);surface(true);
  // Ribbon paths use the same local space as building entrances.
  const paths=config.paths.map(([kind,w,points])=>[kind,w,points.map(([x,z])=>V(x,0,z))]);
  for(const b of config.buildings){
    const [u,v]=b.entry,door=V(b.x+b.scale*(u*cos(b.yaw)+v*sin(b.yaw)),0,b.z+b.scale*(v*cos(b.yaw)-u*sin(b.yaw)));
    let nearest=Infinity,end;
    for(const [, ,points] of paths.slice(0,config.paths.length)){
      const curve=new T.CatmullRomCurve3(points);
      for(const candidate of curve.getPoints(96)){
        const distance=candidate.distanceToSquared(door);
        if(distance<nearest){nearest=distance;end=candidate}
      }
    }
    paths.push(['pavers',1.91,[door.clone().add(V(0,0,-.65)),end]]);
  }
  seed=config.seed;
  const pathSamples=[],stone=new T.DodecahedronGeometry(1),pebbles=[];
  for(const [index,[kind,w,points]] of paths.entries()){
    const curve=new T.CatmullRomCurve3(points),length=curve.getLength(),n=Math.ceil(length/.37);
    const verts=[],faces=[],tint=[];
    for(let i=0;i<=n;i++){
      const p=curve.getPointAt(i/n),dir=curve.getTangentAt(i/n),side=V(dir.z,0,-dir.x);
      pathSamples.push(p);
      for(const s of [-1,1]){
        const q=p.clone().addScaledVector(side,s*(w/2+rand()*.12));
        verts.push(q.x,.019+index*.001,q.z);
        tint.push(...new T.Color(0xe6ae64).lerp(new T.Color(0xffdb91),rand()*.68).toArray());
        if(rand()<.38)place('grass/tuft',q.x+s*side.x*.16,q.z+s*side.z*.16,rand()*pi,.69);
      }
      if(i<n){const k=i*2;faces.push(k,k+2,k+1,k+1,k+2,k+3)}
      for(let j=-1;j<=1;j++){
        if(kind==='sand'&&rand()<.61)continue;
        const q=p.clone().addScaledVector(side,w*(j*.31+.09*rand()));
        const radius=kind==='sand'?.12+rand()*.23:.33;
        pebbles.push([q.x,q.z,Math.atan2(dir.x,dir.z)+rand()*.47,radius,.048+rand()*.03,kind]);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    g.setIndex(faces);g.computeVertexNormals();
    const road=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}));road.userData.walkway=true;road.receiveShadow=true;world.add(road);
  }
  const tiles=new T.InstancedMesh(stone,new T.MeshStandardMaterial(),pebbles.length);
  pebbles.forEach(([x,z,a,r,h,kind],i)=>{
    temp.position.set(x,.024,z);temp.scale.set(r,h,r*.63);temp.rotation.y=a;temp.updateMatrix();tiles.setMatrixAt(i,temp.matrix);
    tiles.setColorAt(i,new T.Color(kind==='brick'?0xd88351:choose([0xfad28c,0xffdea0,0xe8ad69,0xf1c183])));
  });
  tiles.userData.walkway=true;tiles.receiveShadow=true;world.add(tiles);
  function tree(x,z,size,kind){
    place('trees/'+kind+Math.floor(rand()*3),x,z,rand()*6,size,ground(x,z)-.055);
    shadows.push([x,z,1.85*size,1.48*size]);
  }
  config.groves.forEach(([x,z,size],i)=>tree(x,z,size,['pine','apple','cherry','oak','maple','pine','oak','willow'][i%8]));
  for(let x=-21;x<=21;x+=1.97+rand()*.96)tree(x,-17.7-rand()*.61,.84+rand()*.62,choose(['pine','pine','oak','cherry','apple']));
  const bloom=()=>choose(['flowers/daisy','flowers/poppy','flowers/sun','flowers/rose','flowers/hydrangea']);
  for(const b of config.buildings){
    const extent=b.id==='battlefield'?6.95:b.id==='home'?3.3:b.id==='archive'?3.7:4.69;
    shadows.push([b.x,b.z,extent*1.44,extent*1.16]);
    for(const s of [-1,1])for(let j=0;j<5;j++){
      const theta=.7+j*.214,x=b.x+s*extent*sin(theta),z=b.z+extent*cos(theta);
      if(b.id==='battlefield'&&Math.abs(x)<7&&z<5.5)continue;
      if(coast(x,z)<.42||pathSamples.some(p=>Math.hypot(p.x-x,p.z-z)<1.18))continue;
      place('trees/hedge',x,z,-s*theta,.7+rand()*.48);
      place(bloom(),x+s*.35,z+.47,rand()*6,.76+rand()*.59);
    }
  }
  for(let i=0;i<1450;i++){
    const x=rand()*54-27,z=rand()*40-20,d=coast(x,z);
    if(d<.43||pathSamples.some(p=>Math.hypot(p.x-x,p.z-z)<1.1)||config.buildings.some(b=>Math.hypot(b.x-x,b.z-z)<(b.id==='battlefield'?7.8:5.1)))continue;
    const g=ground(x,z);
    place(i%12===0?bloom():i%8===0?'trees/hedge':'grass/tuft',x,z,rand()*6,.45+rand()*.79,g);
  }
  for(let j=0;j<290;j++){
    const a=j*2*pi/290,x=27.41*Math.sign(cos(a))*Math.sqrt(Math.abs(cos(a))),z=20.51*Math.sign(sin(a))*Math.sqrt(Math.abs(sin(a)));
    if(Math.abs(x-river.x)<2&&z>0||Math.abs(x+2)<1.68&&z>0)continue;
    const d=coast(x,z);
    place('rocks/boulder'+j%3,x,z,a,.59+rand()*.81,Math.max(-.86,Math.min(-.34,ground(x,z))-.21));
    if(d>.03&&j%3===0)place('trees/hedge',x*.96,z*.96,a,.73,ground(x*.96,z*.96));
  }
  for(let i=0;i<52;i++){
    const s=i%2?1:-1,z=river.source+i*.377,x=river.x+s*(1.05+rand()*.46);
    if(Math.abs(z-6.63)<1.45||Math.abs(z-16.92)<1.42)continue;
    place('rocks/boulder'+i%3,x,z,i,.46+rand()*.49,-.44);
    place('grass/reeds',x-.26*s,z,i,.64,-.67);
    if(i%3===0)place('flowers/lily',x-s*.9,z,i,.61,-.63)
  }
  for(let i=0;i<4;i++){
    place('furniture/fence',-23.92+i*1.49,16.41,0,.88);
    place('furniture/fence',-22.4+i*1.64,-16.11,0,.81);
    place('furniture/fence',-11.4+i*1.64,19.22,0,.9);
  }
  for(let i=-2;i<=2;i++)for(let j=0;j<3-Math.abs(i)*.76;j++)
    place('rocks/boulder'+j,river.x+i*.91,river.source-.71-j*.24,i,1.26,j*.82);
  const chute=new T.PlaneGeometry(1.96,3.32,18,22),a=chute.attributes.position;
  for(let i=0;i<a.count;i++)a.setZ(i,.048*sin(a.getX(i)*18)-.61*Math.pow((a.getY(i)+1.66)/3.32,5));
  chute.setAttribute('shore',new T.Float32BufferAttribute(Array(a.count).fill(.45),1));
  const waterfall=new T.Mesh(chute,water(clock,true));waterfall.position.set(river.x,.97,river.source+.55);world.add(waterfall);
  const spray=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({color:0xe5fff8}),98);
  world.add(spray);
  updates.push(t=>{
    for(let j=0;j<98;j++){
      const u=(t*.8+j*.139)%1;
      if(j<34){
        const a=j*pi/3;
        temp.position.set(-9.74+1.61*u*cos(a),2.32+u*3-4.4*u*u,4.72+1.61*u*sin(a));
      }else temp.position.set(river.x+sin(j*3.8),-.53+sin(u*pi)*.44,river.source+.6+u*.83);
      temp.scale.setScalar(j<34?.092:.157);temp.updateMatrix();spray.setMatrixAt(j,temp.matrix);
    }
    spray.instanceMatrix.needsUpdate=true;
  });
  const shadowMat=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.1,.16,.04,.42*(1.-smoothstep(.16,.5,length(v-.5))));}'});
  const ao=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-pi/2),shadowMat,shadows.length);
  shadows.forEach(([x,z,w,d],i)=>{temp.position.set(x,ground(x,z)+.066,z);temp.scale.set(w,1,d);temp.updateMatrix();ao.setMatrixAt(i,temp.matrix)});
  world.add(ao);
  for(const [id,instances] of props){
    const source=assets.get(id);
    if(!source)throw Error('Missing scenery '+id);
    source.traverse(obj=>{
      if(!obj.isMesh)return;
      const batch=new T.InstancedMesh(obj.geometry,obj.material,instances.length);
      const foliage=/^(trees|grass|flowers)/.test(id);
      if(foliage)wind(obj.material,clock);
      batch.castShadow=quality!=='low'&&!/^(grass|flowers)/.test(id);
      batch.receiveShadow=true;
      instances.forEach(({x,y,z,yaw,size},i)=>{
        temp.position.set(x,y,z);temp.rotation.y=yaw;temp.scale.setScalar(size);temp.updateMatrix();
        batch.setMatrixAt(i,temp.matrix)
      });
      batch.name=id;world.add(batch);
      if(id==='water/sailboat')updates.push(t=>{batch.position.y=.072*sin(t*1.9)});
    })
  }
  // Paired wings, drifting petals, fish and rings share a single animation clock.
  const flock=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshStandardMaterial({roughness:.85}),68);
  for(let i=0;i<68;i++)flock.setColorAt(i,new T.Color(i<12?0xfff7de:i<36?(i%4<2?0xf99d21:0x58baf0):i<60?0xff9281:0xff8d35));
  world.add(flock);
  const ripples=new T.InstancedMesh(new T.RingGeometry(.95,1,40).rotateX(-pi/2),new T.MeshBasicMaterial({color:0xe1ffff,transparent:true,opacity:.54}),12);
  world.add(ripples);
  updates.push(t=>{
    for(let i=0;i<68;i++){
      const j=i>>1,s=i%2?1:-1;
      temp.rotation.set(0,0,0);
      if(i<36){
        const bird=i<12,u=t*(bird?.23:1.07)+j*2.4,wing=bird?.42:.124;
        const b=config.buildings[(j-6)%config.buildings.length];
        const x=bird?31*sin(u):b.x+2.46*sin(u);
        const z=bird?23*cos(u):b.z+3.41+cos(1.37*u);
        temp.position.set(x+wing*s,(bird?9:1.67)+.47*sin(u*2.77),z);
        temp.rotation.z=s*sin(t*(bird?6:16)+j)*.84;
        temp.scale.set(wing*1.42,.044,wing*.55);
      }else if(i<60){
        const [x,z]=config.groves[(i-36)%config.groves.length];
        temp.position.set(x+1.65*sin(i)+.65*sin(t+i),3.14-(t*.59+i*1.43)%3.14,z+cos(i));
        temp.rotation.set(t,i,t+i);temp.scale.set(.104,.037,.071);
      }else{
        const a=t*.35+i;
        temp.position.set(river.x+.81*sin(a),-.78,11.73+2.85*cos(a));
        temp.rotation.y=-a;temp.scale.set(.29,.087,.116)
      }
      temp.updateMatrix();flock.setMatrixAt(i,temp.matrix)
    }
    flock.instanceMatrix.needsUpdate=true;
    for(let i=0;i<12;i++){
      const a=t*.46+i,u=a%1;
      temp.rotation.set(0,0,0);
      if(i<4)temp.position.set(river.x,-.617,2.41+i*.27);
      else temp.position.set(-9.74+1.49*sin(i*pi/4),.856,4.72+1.49*cos(i*pi/4));
      temp.scale.setScalar(u*(i<4?1.24:.32));temp.updateMatrix();ripples.setMatrixAt(i,temp.matrix)
    }
    ripples.instanceMatrix.needsUpdate=true;
  });
  // Drifting banks stay over the ocean so they never hide the island.
  const clouds=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0xfff9df}),30);
  for(let i=0;i<30;i++){
    const a=Math.floor(i/5)*pi/3,j=i%5-2;
    temp.position.set(41*sin(a)+1.56*j,5+Math.cos(j),36*cos(a)+.57*sin(j));
    temp.scale.set(2.54,1.08+.47*cos(j),1.84);
    temp.updateMatrix();clouds.setMatrixAt(i,temp.matrix)
  }
  clouds.name='clouds';world.add(clouds);updates.push(t=>{clouds.position.x=3.5*sin(t*.079)});
  return t=>{for(const f of updates)f(t)}
}
