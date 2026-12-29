import * as T from '../../public/vendor/three/three.module.min.js';
import {box,ball,rod,cyl,ring,group,part,slab,shape,save,pick,rand,pi} from './model.mjs';
const cream=0xffedcb,sand=0xe2b485,stone=0xc18f68,oak=0xaf6231,brown=0x663724,ink=0x283d3f,
  teal=0x287975,green=0x638667,gold=0xffbf4f,sky=0x78c5c3,verm=0xdb4f32,white=0xfff5dd;
const sides=[-1,1],timber=[oak,0xd98a45,0xbd6c39,0xcc834b];
const wood=(c,x,y,z,w,h,d,r=0,rot)=>box(c,x,y,z,w,h,d,r,rot,'wood');
const wall=(c,x,y,z,w,h,d,r=.04)=>box(c,x,y,z,w,h,d,r,undefined,'stone');
function steps(z,width=2.4,count=3){
  for(let i=0;i<count;i++)wall(i%2?sand:cream,0,.075*(count-i),z+i*.32,width+i*.14,.15*(count-i),.42);
}
function light(x,y,z){
  cyl(brown,x,y,z,.225,.65,.17,6);
  cyl(gold,x,y,z,.24,.45,.20,6,'light');cyl(ink,x,y+.34,z,.34,.19,.08,6,'brass');
  for(const s of sides)rod(ink,[x+s*.16,y-.25,z+.165],[x+s*.12,y+.23,z+.16],.022);
  ball(gold,x,y+.5,z,.085);
}
function pot(x,z,y=0){
  cyl(0xc66b42,x,y+.28,z,.29,.56,.44);cyl(sand,x,y+.53,z,.46,.11);
  for(let i=0;i<12;i++){
    const a=i*2.4,r=i*.028;
    ball(pick([0x528232,0x9ebe34,0x69a839]),x+r*Math.sin(a),y+1.15-i*.04,z+r*Math.cos(a),.25,.3,.25);
    if(i%2)ball(pick([verm,white,gold]),x+1.5*r*Math.sin(a),y+1.32-i*.04,z+1.5*r*Math.cos(a),.12);
  }
}
function door(x,y,z,w,h,c=oak){
  group(x,y,z,0,()=>{
    const r=w/2;
    box(brown,0,(h-r)/2,0,w+.14,h-r,.15);
    rod(brown,[0,h-r,-.08],[0,h-r,.08],r+.08,r+.08,24);
    for(let i=-4;i<4;i++){
      const a=(i+.5)*w/8,b=h-r+Math.sqrt(r*r-a*a);
      wood(c,a,b/2,.09,w*.12,b,.12,.018);
    }
    for(const s of sides){
      wall(cream,s*(r+.12),(h-r)/2,.04,.26,h-r,.34);
      for(const k of [.25,.72]){
        box(brown,s*r*.8,h*k,.18,.32,.085,.06);
        ball(gold,s*r*.86,h*k,.23,.042);
      }
      ball(gold,s*.14,h*.42,.24,.087);
    }
    for(let i=0;i<13;i++){
      const a=(i+.5)*pi/13;
      box(i%2?sand:cream,(r+.11)*Math.cos(a),h-r+(r+.11)*Math.sin(a),.05,(r+.09)*.235,i===6?.4:.28,.36,.025,[0,0,a-pi/2],'stone')
    }
  });
}
function windowAt(x,y,z,w,h,gothic=false){
  group(x,y,z,0,()=>{
    const r=w/2;
    box(ink,0,0,0,w,h,.1);
    rod(ink,[0,h/2,-.06],[0,h/2,.06],r,r,16);
    ring(sand,0,h/2,.07,r,.088,false,pi);
    for(const s of sides){
      box(sand,s*r,0,.06,.12,h,.17);
      box(sky,s*r*.48,.03,.07,r*.8,h*.9,.025,0,undefined,'glass');
      if(gothic)rod(cream,[s*r,h/2,.1],[0,h/2+r*1.56,.1],.065);
    }
    box(cream,0,-h/2,.07,w+.32,.13,.28,.035);
    box(oak,0,r/2,.1,.075,h+r,.1);
    box(oak,0,h*.35,.1,w,.082,.1);
    if(w>1)for(let i=0;i<7;i++)box(pick([verm,teal,sand,gold]),(i-3)*w*.117,-h*.30,.065,w*.09,.22+rand()*.14,.05);
  })
}
function clock(x,y,z,r){
  rod(white,[x,y,z],[x,y,z+.12],r,r,36);
  ring(brown,x,y,z+.12,r,.075);
  for(let i=0;i<12;i++)box(ink,x+r*.8*Math.sin(i*pi/6),y+r*.8*Math.cos(i*pi/6),z+.14,.04,.09,.04,0,[0,0,-i*pi/6]);
  for(const s of sides)rod(ink,[x,y,z+.16],[x+s*r*(s>0?.56:.41),y+r*.37,z+.16],.035);
  ball(gold,x,y,z+.18,.065)
}
function gable(w,d,h,rise,roof,front=cream){
  slab(front,[[-w/2,h],[w/2,h],[0,h+rise]],-d/2,d,'stone');
  const a=Math.atan2(rise,w/2),len=Math.hypot(w/2,rise),rows=Math.ceil(len/.54),cols=Math.ceil(d/.68);
  for(const s of sides){
    const rot=[0,0,-s*a];
    wood(brown,s*w/4,h+rise/2,0,len+.52,.21,d+.6,0,rot);
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const u=(j+.5)/rows;
      box(pick(roof),s*u*(w/2+.22),h+rise+.16-u*(rise+.22*Math.tan(a)),(i-(cols-1)/2)*(d+.55)/cols,
        (len+.48)/rows,.13,(d+.48)/cols,.037,rot);
    }
    for(const t of sides)wood(sand,s*w/4,h+rise/2,t*(d/2+.32),len+.58,.18,.14,.03,rot);
    rod(oak,[s*(w/2+.26),h-.15,-d/2-.28],[s*(w/2+.26),h-.15,d/2+.28],.095)
  }
  rod(pick(roof),[0,h+rise+.2,-d/2-.36],[0,h+rise+.2,d/2+.36],.14)
}
function shell(w,d,h,c){
  wall(stone,0,.22,0,w+.36,.44,d+.36);
  wall(c,0,(h+.36)/2,0,w,h-.36,d);
  wall(sand,0,h-.08,0,w+.24,.2,d+.24);
  for(const s of sides){
    group(s*w/2,0,0,s*pi/2,()=>{for(const a of sides)windowAt(a*d/4,1.53,0,1.08,1.25)});
    group(s*w*.26,1.54,-d/2,pi,()=>windowAt(0,0,0,1.3,1.26));
  }
}
const slate=[0x42736d,0x508781,0x699588,0x407c78];
shell(5.5,4.6,3.3,cream);
gable(5.5,4.6,3.3,2.23,[0xd65b2c,0xe7813d,0xb84727,0xf09647]);
wall(cream,-1.84,4.46,-.96,.8,2.35,.86);
wall(sand,-1.84,5.62,-.96,.97,.22,1.01);
cyl(brown,-1.84,5.83,-.96,.31,.28);
door(0,.43,2.33,1.64,2.53,teal);steps(2.64,2.1);
for(const s of sides){
  windowAt(s*1.92,1.65,2.3,.78,1);
  light(s*1.28,2.56,2.67);pot(s*2,2.82);
  for(let i=0;i<6;i++)ball(pick([0x739939,0xfe8767,0x639434]),s*(.16+i*.19),3.36-i*.069,2.51,.21);
}
windowAt(0,4,2.32,.75,.58);
save('buildings/home');

shell(6.7,4.56,3.18,0xf3d39b);gable(6.7,4.56,3.18,1.53,slate);
door(-1.72,.42,2.32,1.53,2.15);group(-1.72,0,0,0,()=>steps(2.61,1.85));
clock(0,3.54,2.52,.64);light(-.47,2.46,2.63);
wood(brown,1.53,1.67,2.32,3,2,.29,.075);
for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const x=.59+i*.94,y=1.06+j*.61;
  wood(pick([teal,green,oak]),x,y,2.51,.88,.552,.15,.035);
  box(cream,x,y,2.6,.38,.15,.03);
  box(gold,x,y-.1,2.63,.24,.06,.05);
}
for(const s of sides){pot(s*3,2.82);for(let i=0;i<12;i++)ball(pick([0x458742,0x7aab39]),s*(3.22-.18*i),2.83+.1*i,2.59,.24,.28,.21)}
save('buildings/archive');

function pillar(x,h,z){
  cyl(cream,x,.5+h/2,z,.23,h,.173,14,'stone');
  for(const y of [.51,.68,h+.36,h+.52])cyl(y===.51||y>h+.4?sand:cream,x,y,z,.34,.17,.32,14,'stone');
}
shell(8.8,4.92,4.63,0xc88a55);
wall(sand,0,2.53,0,8.95,.17,5.07);
for(const s of sides){
  for(const y of [1.34,3.31]){
    windowAt(s*3.25,y,2.49,1.42,1.14);
    if(y>2){
      group(s*4.4,0,0,s*pi/2,()=>{for(const a of sides)windowAt(a*1.21,y,0,1,1.04)});
      group(s*2.4,y,-2.46,pi,()=>windowAt(0,0,0,1.3,1));
    }
  }
  for(const x of [1.25,2.02])pillar(x*s,4,3.22);
  pot(2.42*s,3.28);light(s*1.5,2.21,2.79)
}
for(const s of sides)box(pick(slate),0,5.22,s*1.39,9.3,.25,3.16,.06,[s*.39,0,0]);
for(let i=-8;i<=8;i++)for(const s of sides)rod(0x548a74,[i*.54,5.88,0],[i*.54,4.79,s*2.84],.038);
rod(teal,[-4.64,5.87,0],[4.64,5.87,0],.13);
wall(cream,0,4.63,3.1,4.99,.34,1.26);
group(0,0,3.02,0,()=>gable(4.96,1,4.8,1.14,slate));
for(const s of sides)for(let i=0;i<5;i++)ball(gold,s*(.18+i*.102),4.99+i*i*.02,3.57,.094,.134,.075);
door(0,.59,2.51,1.7,2.88);steps(3.5,3.52,4);
wall(sand,0,.29,3,4.75,.58,.94);
save('buildings/library');

shell(9.2,4.68,4.35,0xf4ce91);
function spire(x,z,h,r){
  cyl(sand,x,h/2,z,r,h,r*.86,8,'stone');
  for(const y of [h*.48,h-.22,h])cyl(cream,x,y,z,r*1.14,.14,r*1.12,8);
  cyl(0xb6673b,x,h+.56,z,r*1.26,1.03,.028,8,'brass');ball(gold,x,h+1.13,z,.11);
}
for(const s of sides){
  for(const t of sides){
    for(const x of [1.8,2.76,3.72])for(const y of [1.25,3.17])
      group(s*x,y,t*2.35,t<0?pi:0,()=>windowAt(0,0,0,.56,1.02,true));
    for(const x of [1.34,4.5])spire(s*x,t*2.4,x<2?5.74:4.81,x<2?.29:.23);
    for(const x of [2.25,3.38])spire(s*x,t*2.4,4.45,.121);
  }
  group(s*4.6,0,0,s*pi/2,()=>{for(const a of sides)windowAt(a*1.16,3.21,0,.89,1.15,true)});
  pot(s*1.69,3.3);
}
wall(cream,0,2.38,0,9.57,.16,4.87);
wall(sand,0,2.95,2.56,2.55,5.9,1.02);
group(0,0,2.57,0,()=>gable(2.74,1.18,5.79,1.02,[sand,cream]));
for(const s of sides)box(teal,0,4.86,s*1.13,9.3,.2,2.56,.055,[s*.38,0,0]);
for(let i=-7;i<=7;i++)for(const s of sides)rod(0x43857d,[i*.6,5.46,0],[i*.6,4.56,s*2.21],.041);
door(0,.45,3.07,1.76,2.38);steps(3.32,2.2);
for(let i=-1;i<=1;i++)windowAt(i*.61,4.04,3.11,.43,1.42,true);
slab(ink,[[-.67,5.66],[0,5.95],[.67,5.66],[0,5.37]],3.15,.12);
rod(gold,[.47,5.71,3.31],[.47,5.24,3.31],.033);
save('buildings/mastery-hub');
// Vocabulary booth with scalloped striped canvas and a three-target range.
for(let i=-6;i<=6;i++)wood(pick(timber),i*.59,.18,0,.577,.36,4.31);
for(const s of sides){
  for(const t of sides){
    wood(oak,s*3.52,2.19,t*1.8,.29,4.26,.29,.035);
    rod(oak,[s*3.5,3.14,t*1.81],[s*2.54,4.13,t*1.81],.118);
  }
  wood(brown,0,4.06,s*1.8,8.08,.26,.26);
  light(s*3.53,3.15,2.15);
}
for(let i=-5;i<=5;i++){
  const c=i%2?white:green;
  for(const s of sides)box(c,i*.75,4.56,1.14*s,.757,.16,2.42,.055,[s*.281,0,0]);
  box(c,i*.75,4.13,2.29,.751,.43,.18,.088);
  ball(c,i*.75,3.96,2.29,.386,.211,.108,1);
  wood(pick(timber),i*.62,.81,1.73,.608,.9,.17);
  for(let j=0;j<4;j++)wood(pick(timber),i*.62,.7+j*.86,-1.89,.608,.84,.13)
}
wood(oak,0,1.25,1.74,7.14,.22,.72,.052);
for(let i=-1;i<=1;i++){
  const x=i*2.06;
  wood(brown,x,1.46,.57,.19,2.18,.21);
  for(let j=0;j<6;j++)rod([brown,cream,teal,cream,verm,gold][j],[x,2.12,.56+j*.065],[x,2.12,.72+j*.065],.86-.144*j,.86-.144*j,32);
  box(cream,x,3.5,1.83,1.76,.54,.12,.036,[0,0,.05*i]);
  const letters=[[' 111 111 10001 ',' 101 010 11011 ',' 111 010 10101 ',' 101 010 10001 ',' 101 111 10001 '],
    ['  101 111 111  ','  101 010 010  ','  111 010 010  ','  101 010 010  ','  101 111 010  '],
    ['10001 111 10001','10001 010 11001','10101 010 10101','11011 010 10011','10001 111 10001']][i+1];
  group(x,3.5,1.912,0,()=>letters.forEach((row,j)=>[...row].forEach((bit,k)=>{
    if(bit==='1')box(brown,(k-7)*.085,(2-j)*.067+(k-7)*i*.004,0,.088,.07,.033)
  })));
}
cyl(brown,-3.31,.55,2.52,.33,1.1,.41);
for(let i=-2;i<=2;i++)rod(gold,[-3.31,.75,2.52],[-3.31+i*.22,2.08,2.51],.042);
save('buildings/hunting-area');

wood(brown,0,.42,0,8.08,.84,5.6,.14);
for(let i=-8;i<=8;i++)wood(pick(timber),i*.46,.85,0,.45,.18,5.64);
for(const s of sides){
  for(const t of sides){
    wood(oak,s*3.84,1.73,t*2.55,.38,2.04,.38,.065);
    ball(gold,s*3.84,2.79,t*2.55,.22);
  }
  for(const y of [1.3,1.88,2.42])rod(white,[s*3.84,y,-2.55],[s*3.84,y,2.55],.067);
}
for(const y of [1.3,1.88,2.42])rod(cream,[-3.84,y,-2.55],[3.84,y,-2.55],.067);
for(let i=0;i<5;i++)wood(pick(timber),0,(5-i)*.094,2.92+i*.31,2.41,(5-i)*.188,.325,.024);
for(let i=-1;i<=1;i++){
  const x=i*2.39,c=[0x73ae71,verm,0xffaa31][i+1];
  cyl(ink,x,1.18,0,.68,.5,.57);cyl(brown,x,1.62,0,.23,.65);
  cyl(c,x,2.27,0,.52,1.28,.78,16);
  for(const s of sides)ball(c,x+.55*s,2.61,0,.41,.47,.54,1);
  ball(c,x,3.41,0,.48,.55,.46,2);
  const glyphs=[['111','010','010','010','010'],['111','100','111','100','100'],['1010111','1110100','1110101','1110101','1010111']][i+1];
  glyphs.forEach((row,y)=>[...row].forEach((bit,j)=>{if(bit==='1')box(i===1?brown:white,x+(j-(row.length-1)/2)*.135,2.63-y*.14,.79-y*.023,.14,.15,.098)}))
}
for(const s of sides){ball(verm,-2+s*.32,1.11,2.94,.33,.42,.37,1);rod(brown,[-2,1.94,2.85],[-2+s*.32,1.32,2.94],.044)}
save('buildings/critical-strike');

// Glazed triangulated conservatory, with furnished reading stations.
cyl(sand,0,.24,0,4.65,.48,4.65,36,'stone');
cyl(oak,0,.49,0,4.59,.13,4.59,36,'wood');
const dome=new T.IcosahedronGeometry(4.49,2),pos=dome.attributes.position,edges=new Set();
for(let i=0;i<pos.count;i+=3){
  const v=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(pos,i+k));
  if(v.every(p=>p.y<-.01))continue;
  for(const p of v)p.y=Math.max(0,p.y)+.58;
  if(v.every(p=>p.z>3.22&&p.y<3.3))continue;
  const g=new T.BufferGeometry().setFromPoints(v);g.computeVertexNormals();
  shape(g,0x9ce2d3,0,0,0,undefined,undefined,'glass');
  v.forEach((p,k)=>{
    const a=p.toArray(),b=v[(k+1)%3].toArray(),id=[a.join(),b.join()].sort().join();
    if(!edges.has(id))rod(0x547674,a,b,.057,.057,7,'brass');edges.add(id);
  });
}
ring(gold,0,.62,0,4.51,.085,true);steps(4.49,2.45,4);
for(let i=-1;i<=1;i++){
  group(i*2.18,0,i===0?-.71:.74,-i*.28,()=>{
    wood(oak,0,1.56,0,1.84,.17,1.12,.042);
    for(const s of sides){
      for(const t of sides)wood(brown,s*.76,1,t*.43,.11,1,.11);
      box(white,s*.34,1.75,0,.68,.13,.81,.035,[-.18,0,s*.16]);
    }
    wood(oak,0,1,-.88,1,.14,.74);wood(oak,0,1.42,-1.23,1,.9,.13);
    cyl(ink,0,.77,-.89,.13,.53);
    rod(brown,[0,3.26,0],[0,i?4.12:4.94,0],.026);
    ball(gold,0,3.02,0,.25,.26,.25,1,'light');
    cyl(gold,0,3.25,0,.42,.27,.12,14,'brass');
  })
}
wood(brown,0,1.73,-2.91,.21,2.62,.24);
clock(0,3.18,-2.74,.68);
for(const s of sides)pot(s*3.63,-1,.55);
save('buildings/training-ground');

shape(new T.SphereGeometry(1,24,10,0,pi*2,0,pi/2),0x79823e,0,0,-.26,[4.93,4.69,3.78]);
for(let j=0;j<4;j++)for(let i=0;i<24;i++){
  const a=i*pi/12+j*.094,r=Math.cos(j*.38);
  if(Math.cos(a)>.72&&j<3)continue;
  ball(pick([0x8a8471,0xb8ac94,0x8a826d]),4.15*Math.sin(a)*r,.51+j*1.07,3.14*Math.cos(a)*r-.18,.99,1.18,.88);
  ball(pick([0x829831,0x6d9639,0x96b641]),4.15*Math.sin(a)*r,1.42+j*1.07,3.14*Math.cos(a)*r-.15,.92,.47,.83)
}
wall(stone,0,1.23,2.54,5.8,2.46,1.05);
rod(stone,[0,1.61,2.36],[0,1.61,3.06],2.79,2.79,36);
door(0,.28,3.14,3.88,3.8);steps(3.52,3.76,2);
for(const s of sides){light(s*2.47,2.26,3.42);pot(2.85*s,3.25)}
part('Cipher',()=>{
  rod(cream,[0,1.88,3.42],[0,1.88,3.72],1.2,1.2,36);
  ring(gold,0,1.88,3.73,1.18,.112,false,pi*2,'brass');
  for(let j=0;j<16;j++)ball(brown,.99*Math.sin(j*pi/8),1.88+.99*Math.cos(j*pi/8),3.77,.054);
  ring(ink,0,2.16,3.77,.316,.087);
  box(oak,0,1.73,3.82,.91,.63,.15,.081);
  ball(ink,0,1.81,3.93,.128);box(ink,0,1.68,3.93,.11,.22,.05);
});
save('buildings/escape-room');

// Hollow arena with two tiers of arcades and a recessed sand floor.
cyl(0xe6bc84,0,.15,0,5.87,.3,5.87,48,'stone');
for(const y of [.39,2.31,4.27]){
  ring(cream,0,y,0,5.58,.22,true);
  ring(sand,0,y+.19,0,5.58,.12,true);
}
for(let i=0;i<24;i++){
  group(0,0,0,i*pi/12,()=>{
    for(const y of [.49,2.44]){
      wall(0xe5b47c,0,y+.86,5.53,1.51,1.79,.41,.018);
      box(ink,0,y+.603,5.755,.76,1.12,.057);
      rod(ink,[0,y+1.14,5.7],[0,y+1.14,5.79],.38,.38,16);
      ring(cream,0,y+1.14,5.8,.4,.079,false,pi);
      for(const s of sides)box(sand,.435*s,y+.62,5.79,.13,1.13,.12)
    }
    if(i%2)wall(sand,0,4.66,5.58,1.35,.52,.46);
    for(let k=0;k<4;k++)box(k%2?sand:cream,0,.56+k*.41,3.67+k*.43,1.39,.44,.58)
  })
}
wall(sand,0,1.99,5.73,4.01,3.98,1.09);
rod(sand,[0,2.85,5.28],[0,2.85,6.25],2.16,2.16,32);
door(0,.45,6.33,3.04,3.52);steps(6.6,3.29);
for(const s of sides){
  const color=s>0?verm:teal;
  group(0,0,0,s*.57,()=>{
    cyl(gold,0,4.33,5.54,.081,5.48,.081,10,'brass');ball(gold,0,7.14,5.54,.19);
    part('Pennants',()=>slab(color,[[0,6.94],[s*1.2,7.04],[s*2.22,6.58],[s*1.62,6.36],[s*2.02,6.06],[s*.91,6.23],[0,5.94]],5.55,.073));
    slab(color,[[-.91,4.26],[.91,4.26],[.91,1.81],[0,1.16],[-.91,1.81]],5.92,.128);
    rod(gold,[-1,4.32,6.02],[1,4.32,6.02],.09);
    for(const t of sides){
      rod(cream,[t*.49,2.3,6.12],[-t*.51,3.48,6.12],.075,.055);
      rod(gold,[t*.18,2.33,6.16],[t*.59,2.72,6.16],.06)
    }
  })
}
cyl(gold,0,4.59,6.32,.16,.63,.49,18,'brass');
cyl(gold,0,4.13,6.32,.31,.12);cyl(gold,0,4.24,6.32,.1,.23);
for(const s of sides)ring(gold,s*.43,4.68,6.31,.22,.065);
save('buildings/battlefield');
