// Temporary compatibility bridge while the AI function remains hosted on Netlify.
// This keeps the browser talking to the same-origin /api/ai-assistant endpoint.
// The Groq API key stays server-side in the existing Netlify environment.
interface Env {
  NETLIFY_FUNCTION_ORIGIN?: string;
}

interface Context {
  request: Request;
  env: Env;
}

export const onRequestPost = async ({ request, env }: Context): Promise<Response> => {
  const origin = env.NETLIFY_FUNCTION_ORIGIN?.replace(/\/$/, '');
  if (!origin) {
    return Response.json(
      { error: 'AI backend chưa được cấu hình trên Cloudflare (NETLIFY_FUNCTION_ORIGIN).' },
      { status: 503 },
    );
  }

  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  const authorization = request.headers.get('authorization');
  const clientIp = request.headers.get('cf-connecting-ip');

  if (contentType) headers.set('content-type', contentType);
  if (authorization) headers.set('authorization', authorization);
  if (clientIp) headers.set('x-forwarded-for', clientIp);

  try {
    const upstream = await fetch(`${origin}/api/ai-assistant`, {
      method: 'POST',
      headers,
      body: await request.arrayBuffer(),
    });

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set('cache-control', 'no-store');

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { error: 'Không thể kết nối tới AI backend. Vui lòng thử lại sau.' },
      { status: 502 },
    );
  }
};

export const onRequest = async ({ request }: Context): Promise<Response | undefined> => {
  if (request.method === 'POST') return undefined;
  return new Response('Method Not Allowed', {
    status: 405,
    headers: { Allow: 'POST' },
  });
};
