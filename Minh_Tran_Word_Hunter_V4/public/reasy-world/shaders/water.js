import * as T from '../../vendor/three/three.module.min.js';
export function water(clock,flow=false){
  return new T.ShaderMaterial({
    uniforms:{time:clock,channel:{value:new T.Vector4()},moonlight:{value:1},
      bursts:{value:Array.from({length:3},()=>new T.Vector4(0,0,0,0))},
      origins:{value:Array.from({length:3},()=>new T.Vector2())},
      night:{value:0},shoreGlow:{value:1},fall:{value:flow?1:0}},side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time,fall;
      varying vec3 v;
      varying float depth;
      varying vec2 screen;
      attribute float shore;
      void main(){
        v=position;
        v.y+=.032*sin(position.x*2.4+time*1.5)*cos(position.z*2.1-time)*(1.-fall);
        depth=shore;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
        screen=gl_Position.xy/gl_Position.w;
      }`,
    fragmentShader:`
      uniform float night,shoreGlow,moonlight;
      uniform vec4 channel,bursts[3];
      uniform vec2 origins[3];
      varying vec3 v;
      varying float depth;
      varying vec2 screen;
      uniform float time,fall;
      void main(){
        vec2 p=mix(v.xz,vec2(v.x*3.,-v.y),fall);
        float t=time*(.8+fall*3.);
        float a=sin(p.x*4.6+sin(3.*p.y+t)+t);
        float b=cos(5.1*p.y-1.73*t+sin(2.7*p.x-t));
        float c=cos(7.1*p.y-t+sin(2.2*p.x+t));
        float caustic=pow(abs(.45*a+.55*b),9.);
        float crest=smoothstep(.93,.998,(a+b+c)/3.);
        float rim=(1.-smoothstep(.12,.24,depth+.036*a))*(.6+.24*b);
        vec3 col=mix(vec3(.09,.76,.61),vec3(.019,.344,.58),smoothstep(.15,5.,depth+.15*a));
        col+=vec3(.024,.067,.061)*caustic+.018*c+.33*crest;
        float fresnel=pow(1.-abs(dot(normalize(cameraPosition-v),normalize(vec3(.12*a,1.,.11*b)))),3.);
        col=mix(col,vec3(.88,1.,.99),clamp(rim+.39*fresnel+fall*(.34+.24*a+.19*c),0.,1.));
        if(night>0.){
          float glow=shoreGlow*(1.-smoothstep(.0,2.8,depth+.16*a))*(.65+.23*b);
          vec3 sea=vec3(.002,.014,.063)+vec3(.003,.018,.044)*(.6+.28*c+caustic+crest);
          sea+=vec3(.01,.68,.61)*(glow+fall*(.72+.21*a));
          float horizon=smoothstep(.26,.68,screen.y)*(1.-fall);
          vec3 sky=mix(vec3(.006,.032,.125),vec3(.002,.003,.028),smoothstep(.3,1.,screen.y));
          sky+=vec3(.012,.014,.054)*exp(-16.*abs(screen.y-.74-screen.x*.28));
          float moon=exp(-60.*abs(screen.x-.47+.018*a))*(.12+.09*b+.34*crest);
          sea+=vec3(.65,.65,.54)*moon*moonlight;
          col=mix(col,mix(sea,sky,horizon),night);
        }
        // The stream and the ocean share the same mesh. Keep the reflected
        // highlights in water fragments so bridges and rocks occlude them.
        if(fall<.5 && bursts[0].w+bursts[1].w+bursts[2].w>0.){
          float bend=v.x-channel.x-.20*sin(v.z*.83);
          float channelMask=(1.-smoothstep(.55,1.,abs(bend)/channel.z))
            *smoothstep(channel.y-.5,channel.y+.5,v.z)*(1.-smoothstep(channel.w-1.,channel.w+1.,v.z));
          float row=screen.y*455.+t*3.;
          float wave=sin(row+1.7*b)+.58*cos(row*2.4+a)+.31*c;
          float glint=.09+.35*smoothstep(.3,1.4,wave)+1.6*smoothstep(1.18,1.7,wave);
          vec3 reflected=vec3(0.);
          for(int i=0;i<3;i++){
            vec2 delta=origins[i]-screen;
            float along=smoothstep(-.12,.05,delta.y)*(1.-smoothstep(.45,1.14,delta.y));
            float dx=abs(delta.x+.016*wave+.009*c);
            float ribbon=exp(-dx*24.)*along;
            float stripe=exp(-1.5*abs(bend+.32*wave+.35*float(i-1)));
            float stream=channelMask*stripe*(i==1?1.35:.65);
            reflected+=bursts[i].rgb*bursts[i].w*(ribbon+stream)*glint;
          }
          col=col*(1.-.66*channelMask*clamp(length(reflected)*3.,0.,1.))+reflected;
        }
        gl_FragColor=vec4(col,mix(.75,.985,smoothstep(.0,.72,depth)));
        #include <colorspace_fragment>
      }`
  })
}
export function wind(material,clock){
  material.onBeforeCompile=shader=>{
    shader.uniforms.worldTime=clock;
    shader.vertexShader='uniform float worldTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x+=position.y*.014*sin(worldTime*1.37+instanceMatrix[3].x+position.y*.56);
      transformed.z+=position.y*.009*cos(worldTime+instanceMatrix[3].z);
    `);
  };
}
