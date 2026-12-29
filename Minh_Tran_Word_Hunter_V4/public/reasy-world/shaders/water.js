import * as T from '../../vendor/three/three.module.min.js';
export function water(clock,flow=false){
  return new T.ShaderMaterial({
    uniforms:{time:clock,fall:{value:flow?1:0}},side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time,fall;
      varying vec3 v;
      varying float depth;
      attribute float shore;
      void main(){
        v=position;
        v.y+=.032*sin(position.x*2.4+time*1.5)*cos(position.z*2.1-time)*(1.-fall);
        depth=shore;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
      }`,
    fragmentShader:`
      varying vec3 v;
      varying float depth;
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
