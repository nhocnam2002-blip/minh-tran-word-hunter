import {box,ball,rod,cyl,ring,group,slab,save,pick,rand,pi} from './model.mjs';
const bark=0x834329,oak=0xbc7040,leaf=0x579036,lemon=0xa2c936,light=0xffd460,cream=0xffebc3,ink=0x294549;
const sides=[-1,1];
for(const [type,colors] of Object.entries({
  oak:[0x346832,leaf,0x84bb37,lemon],maple:[0x9a421f,0xd04724,0xf86d26,0xffb739],
  cherry:[0xb74a64,0xec6b7e,0xff9db0,0xffc3c1],apple:[0x2f6636,0x50862c,0x86bc2c,0xaed640],
  pine:[0x1f5144,0x22654f,0x3d8951,0x68a552],willow:[0x25664a,0x40944d,0x65ad41,0x97c949]
})){
  for(let v=0;v<3;v++){
    const h=2.7+v*.29;
    for(let k=0;k<5;k++)rod(bark,[0,.58,0],[.6*Math.cos(k*1.26),.05,.6*Math.sin(k*1.26)],.19,.037,6);
    rod(bark,[0,0,0],[.1,h,0],.285,.115,9);
    for(let i=0;i<6;i++){
      const a=i*2.4+v,r=i===5?0:.76+rand()*.48;
      const x=r*Math.cos(a),z=r*Math.sin(a),y=h+i*.13+(i===5?.69:0);
      if(type==='pine'){
        cyl(colors[Math.floor(i*.64)],0,1.85+i*.61,0,1.45-i*.162,1.84+i*.066,.06,9);
        for(let k=0;k<5;k++)cyl(colors[Math.floor(i*.64)],(1-i*.12)*Math.sin(k*1.26+a),1.67+i*.61,(1-i*.12)*Math.cos(k*1.26+a),.55-i*.057,1.19,.05,6);
        continue;
      }
      rod(bark,[0,h*.44+i*.16,0],[x,y,z],.146,.069,7);
      rod(bark,[x*.7,y-.51,z*.7],[x+.4,y+.22,z],.067,.021,5);
      ball(colors[0],x,y-.27,z,1.07,.84,1);
      ball(colors[1],x,y+.036,z,1.13,1,1.17,1);
      for(let k=0;k<6;k++){
        const b=k*2.4,w=k*.12;
        ball(colors[k<2?3:2],x+w*Math.sin(b),y+1-k*.115,z+w*Math.cos(b),.52+rand()*.34,.52,.64);
        if(type==='willow')ball(colors[k%3],x*1.56+.43*Math.sin(b),y-.66+rand()*.6,z*1.56+.39*Math.cos(b),.36,1.28,.32);
        if(type==='apple')ball(0xf14316,x*1.72+.51*Math.sin(b),y+rand()-.58,z*1.72+.48*Math.cos(b),.146);
      }
    }
    save('trees/'+type+v)
  }
}
for(let i=0;i<9;i++)ball([0x357537,leaf,lemon][i%3],Math.sin(i*2.4)*.49,i%3*.15+.29,Math.cos(i*2.4)*.33,.52,.48,.47);
save('trees/hedge');
for(const [name,c] of Object.entries({poppy:0xfa502b,daisy:0xfffdf0,sun:0xffc300,hydrangea:0x9188ff,rose:0xff7593})){
  for(let i=0;i<5;i++){
    const x=.37*Math.sin(i*2.4),z=.32*Math.cos(i*2.4),y=.28+rand()*.45+(name==='sun'?.44:0);
    rod(leaf,[x,0,z],[x,y,z],.038,.028,5);
    ball(leaf,x,.18,z,.26,.217,.23);
    for(let j=0;j<6;j++)ball(c,x+.124*Math.sin(j*pi/3),y+.09*Math.cos(j*pi/3),z+.095*Math.cos(j*pi/3),.112,.094,.093);
    ball(name==='sun'?bark:light,x,y+.06,z+.1,.098)
  }
  save('flowers/'+name)
}
for(let i=0;i<8;i++){
  const x=rand()-.5,z=rand()-.5;
  rod(pick([leaf,lemon,0xc5d743]),[x,0,z],[x+.13,rand()*.32+.12,z-.084],.056,0,4)
}
save('grass/tuft');
for(let i=0;i<6;i++){
  const x=rand()-.5,z=rand()-.5,y=.73+rand()*.71;
  cyl(leaf,x,y/2,z,.04,y,.024,5);cyl(oak,x,y,z,.067,.37,.056,6);
}
save('grass/reeds');
cyl(0x51983b,0,0,0,.46,.035,.47,12);
for(let i=0;i<7;i++)ball(0xffa3b5,.12*Math.cos(i*.9),.1,.12*Math.sin(i*.9),.086,.15,.092);
ball(light,0,.14,0,.12);save('flowers/lily');
for(let i=0;i<3;i++){
  ball([0xb99170,0xb5ab91,0x8e8676][i],0,.14,0,.83,.53+i*.13,.66,0);
  save('rocks/boulder'+i)
}
for(const s of sides){
  box(bark,s*.82,.54,0,.155,1.1,.155,.025);
  cyl(cream,s*.82,1.14,0,.15,.21,.01,4);
}
for(const y of [.39,.86])box(oak,0,y,0,1.85,.17,.12,.021);
save('furniture/fence');
for(const s of sides)box(ink,s*.82,.32,0,.136,.65,.63);
for(let i=0;i<3;i++)box(oak,0,.62,i*.23-.22,2.14,.12,.2,.024);
for(const y of [.95,1.22])box(oak,0,y,-.36,2.14,.21,.1,.026);
for(const s of sides)box(ink,s*.82,.95,-.42,.08,.72,.1);
save('furniture/bench');
cyl(ink,0,1,0,.087,2,.052);cyl(ink,0,.21,0,.18,.41,.125);
cyl(ink,0,1.98,0,.31,.12);cyl(light,0,2.32,0,.22,.61,.28,6,'light');
cyl(ink,0,2.75,0,.39,.31,.034,6);ball(light,0,2.96,0,.085);
save('furniture/lamp');
cyl(cream,0,.37,0,1.82,.74,1.96,32);ring(0xd39e66,0,.77,0,1.89,.15,true);
cyl(0x39b9d5,0,.8,0,1.76,.075,1.78,32);
cyl(cream,0,1.21,0,.49,.88,.27);cyl(cream,0,1.74,0,.38,.33,.96);
ring(cream,0,1.92,0,.94,.09,true);ball(light,0,2.19,0,.23);
save('water/fountain');
for(let i=-6;i<=6;i++){
  const y=.24-.006*i*i;
  box(pick([oak,0xdf9250,0xd08041]),i*.418,y,0,.412,.18,2.19,.036);
  for(const s of sides){
    if(i%2===0)cyl(bark,i*.418,y+.32,s*1.05,.104,1.53);
    if(i<6)rod(oak,[i*.418,y+1,s*1.05],[(i+1)*.418,.24-.006*(i+1)**2+1,s*1.05],.081)
  }
}
save('bridges/footbridge');
for(const s of sides){
  box(bark,0,.25,s*.54,2.85,.52,.13,.06);
  for(const t of sides)box(oak,t*1.37,.22,s*.31,.64,.44,.12,.042,[0,-s*t*.77,0])
}
box(oak,0,.15,0,2.78,.15,1.02);
rod(bark,[0,.12,0],[0,2.99,0],.061);
slab(cream,[[-1.46,.72],[-.1,2.88],[-.1,.72]],0,.07);
slab(0xf96c3b,[[.11,.72],[.11,2.61],[1.18,.72]],0,.07);
save('water/sailboat');
cyl(oak,0,.69,0,.096,1.38);
box(0xe94d30,0,1.51,0,.75,.48,.68,.12);box(cream,0,1.53,.35,.49,.12,.04);
save('decorations/mailbox');
for(let i=-3;i<=3;i++)box(oak,0,.26,i*.45,2.6,.18,.44,.032);
for(const s of sides)for(const t of sides)cyl(bark,s*1.25,.21,t*1.3,.124,1.64);
save('roads/dock');
for(const s of sides){
  ball(ink,s*.18,.144,0,.18,.144,.225);ball(ink,s*.39,.65,0,.16,.26,.174);
  cyl(ink,s*.33,1.69,0,.225,.446,.01,6)
}
ball(ink,0,.59,0,.43,.55,.36,1);ball(ink,0,1.23,0,.612,.5,.47,2);
ball(cream,0,1.14,.27,.548,.353,.262,1);
for(const s of sides){
  ball(cream,s*.226,1.31,.396,.202,.218,.12,1);
  ring(ink,s*.226,1.31,.49,.215,.032);ball(ink,s*.226,1.31,.523,.067);
}
ball(0xf47864,0,1.13,.536,.065);box(0xd34520,0,.777,.374,.22,.164,.074);
rod(oak,[.49,.61,.15],[.73,1.65,.05],.033);ball(light,.73,1.67,.05,.137);
save('decorations/reasy');
