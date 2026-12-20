import wordHunterApi from './shared/api.cjs';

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

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const body = request.method === 'POST' ? await readBody(request) : '';
      if (body === null) return Response.json({error:'Request too large.'},{status:413,headers:{'Cache-Control':'no-store'}});
      const result = await wordHunterApi.handler({
        httpMethod: request.method,
        headers: Object.fromEntries(request.headers.entries()),
        body,
      });

      return new Response(result.body, {
        status: result.statusCode,
        headers: result.headers,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
