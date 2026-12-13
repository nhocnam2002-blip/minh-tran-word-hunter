import wordHunterApi from '../shared/api.cjs';

const ENV_KEYS = ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','TEACHER_KEY','SESSION_SECRET','OPENAI_API_KEY','OPENAI_MODEL'];

export async function onRequest({ request, env }) {
  for (const key of ENV_KEYS) {
    if (typeof env[key] === 'string') process.env[key] = env[key];
    else delete process.env[key];
  }
  const result = await wordHunterApi.handler({
    httpMethod: request.method,
    headers: Object.fromEntries(request.headers.entries()),
    body: request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text(),
  });
  return new Response(result.body, { status: result.statusCode, headers: result.headers });
}
