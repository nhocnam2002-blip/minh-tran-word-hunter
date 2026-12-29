// Usage from the application root: node scripts/reasy-world/preview.mjs output.html
import fs from 'node:fs';

const [destination]=process.argv.slice(2);
if(!destination)throw Error('Provide an output HTML path');
const file=s=>fs.readFileSync(s,'utf8'),base64=s=>fs.readFileSync(s).toString('base64');
const entry=file('reasy-adventure/map.js.txt')
  .replace("import('/reasy-world/world.js')","import('world')")
  .replace("root,stage,byId,localized,vi:","file:window.readAsset,root,stage,byId,localized,vi:")
  .replace("const url = new URL(options.mapUrl || './map.webp', import.meta.url);","const url = {href:window.cover,origin:location.origin,protocol:'https:'};")
  .replace("world=await createWorld","world=window.previewScene=await createWorld")
  + `
let handle;
async function demo(){
  const root=document.querySelector('#map');
  handle?.dispose();
  handle=await mountAdventureMap(root,{
    language:'vi',fullscreen:true,authorize:async()=>({allowed:true,role:'admin'}),
    navigate(id){
      const b=viLabels[id],note=document.querySelector('#note');
      note.textContent=b[0]+' · '+b[1];note.hidden=false;clearTimeout(demo.timer);
      demo.timer=setTimeout(()=>note.hidden=true,4200)
    },onExit:()=>{}
  });
  root.querySelector('.ra-toolbar .ra-exit').remove();
  root.querySelector('.ra-preview-label').textContent='Reasy World · Xem thử';
}
demo();`;
const sources={
  three:file('public/vendor/three/three.module.min.js'),
  utils:file('public/vendor/three/BufferGeometryUtils.js'),
  loader:file('public/vendor/three/GLTFLoader.js'),
  orbit:file('public/reasy-world/camera/orbit.js'),
  shaders:file('public/reasy-world/shaders/water.js'),
  island:file('public/reasy-world/environment/island.js'),
  'building-palette':file('public/reasy-world/building-palette.js'),
  world:file('public/reasy-world/world.js')
};
const imports={};
for(const [key,src] of Object.entries(sources)){
  const js=src.replace(/from '[^']+\/(three.module.min|BufferGeometryUtils|GLTFLoader|orbit|water|island|building-palette)\.js'/g,
    (_,name)=>"from '"+({'three.module.min':'three',BufferGeometryUtils:'utils',GLTFLoader:'loader',water:'shaders'}[name]||name)+"'");
  imports[key]='data:text/javascript;base64,'+Buffer.from(js).toString('base64');
}
const code=entry;
fs.writeFileSync(destination,`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reasy World · Adventure 3D</title><style>
body{margin:0;font:16px system-ui;background:#bce4ea}
#map{height:100dvh}#note{position:fixed;top:58px;left:50%;transform:translateX(-50%);padding:12px 19px;background:#fff7dc;border-radius:16px;color:#21472e;max-width:82vw;box-shadow:0 2px 10px #0002;pointer-events:none}
${file('reasy-adventure/map.css.txt')}
</style><body><div id="map"></div><aside id="note" hidden></aside>
<script type="importmap">${JSON.stringify({imports})}</script><script type="module">
window.cover='data:image/webp;base64,${base64('reasy-adventure/map.webp')}';
const pack='${base64('public/reasy-world/island.bin')}';
window.readAsset=async path=>path.endsWith('.json')?new TextEncoder().encode(${JSON.stringify(file('public/reasy-world/maps/island.json'))}).buffer:Uint8Array.from(atob(pack),c=>c.charCodeAt(0)).buffer;
${code.replaceAll('</script','<\\/script')}
</script></body></html>`);
