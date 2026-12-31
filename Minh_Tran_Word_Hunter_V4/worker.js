export {Festival} from "./festival.mjs";
const festival=env=>env.FESTIVAL.get(env.FESTIVAL.idFromName("world"));
import wordHunterApi from './shared/api.cjs';

import script from './reasy-adventure/map.js.txt';
import styles from './reasy-adventure/map.css.txt';
import picture from './reasy-adventure/map.webp';

const adventureFiles = new Map([
  ['map.js',[script,'text/javascript; charset=utf-8']],
  ['map.css',[styles,'text/css; charset=utf-8']],
  ['map.webp',[picture,'image/webp']]
]);

async function adventureAsset(request, pathname) {
  const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
    'Cross-Origin-Resource-Policy':'same-origin'};
  const file = adventureFiles.get(pathname.slice('/api/adventure/'.length));
  if (!file || request.method !== 'GET') return new Response(null,{status:404,headers});
  const result = await wordHunterApi.handler({
    httpMethod:'POST',
    headers:{...Object.fromEntries(request.headers),'x-reasy-session':'1'},
    body:JSON.stringify({action:'adventureAccess'})
  });
  if (result.statusCode !== 200 || JSON.parse(result.body)?.allowed !== true)
    return new Response(null,{status:result.statusCode === 401 ? 401 : 403,headers});
  return new Response(file[0],{headers:{...headers,'Content-Type':file[1]}});
}

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > 10000000) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = '';
  while (true) {
    const {value, done} = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > 10000000) { await reader.cancel(); return null; }
    text += decoder.decode(value, {stream:true});
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if(pathname==="/api/festival" && request.headers.get("Upgrade")?.toLowerCase()==="websocket"){
      if(request.method!=="GET"||request.headers.get("Origin")!==new URL(request.url).origin)return new Response(null,{status:403});
      const access=await wordHunterApi.handler({httpMethod:"POST",headers:{...Object.fromEntries(request.headers),"x-reasy-session":"1"},body:JSON.stringify({action:"adventureAccess"})});
      if(access.statusCode!==200)return new Response(null,{status:403});
      return festival(env).fetch(request);
    }
    if (pathname.startsWith('/api/adventure/')) return adventureAsset(request,pathname);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const body = request.method === 'POST' ? await readBody(request) : '';
      if (body === null) return Response.json({error:'Request too large.'},{status:413,headers:{'Cache-Control':'no-store'}});
      const result = await wordHunterApi.handler({
        httpMethod: request.method,
        headers: Object.fromEntries(request.headers.entries()),
        body,
        festivalState: async ()=> (await festival(env).fetch("https://internal/snapshot")).json(),
        festival: async (actor,command)=> (await festival(env).fetch("https://internal/control",{method:"POST",body:JSON.stringify({actor,command})})).json(),
      });

      return new Response(result.body, {
        status: result.statusCode,
        headers: result.headers,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
