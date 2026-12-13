import wordHunterApi from './shared/api.cjs';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const result = await wordHunterApi.handler({
        httpMethod: request.method,
        headers: Object.fromEntries(request.headers.entries()),
        body: request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text(),
      });

      return new Response(result.body, {
        status: result.statusCode,
        headers: result.headers,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
