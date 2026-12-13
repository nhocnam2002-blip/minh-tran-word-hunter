import wordHunterApi from '../shared/api.cjs';

export async function onRequest({ request }) {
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
