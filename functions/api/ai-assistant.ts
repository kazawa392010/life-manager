// Cloudflare Pages Function: forward AI requests to the existing Netlify
// function while the scheduled notification worker is migrated separately.
// Secrets remain on the Netlify server; this function never embeds API keys.
interface Env {
  NETLIFY_FUNCTION_ORIGIN?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

export const onRequest = async ({ request, env }: PagesContext): Promise<Response> => {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'POST' },
    });
  }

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
      redirect: 'error',
    });

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set('cache-control', 'no-store');
    responseHeaders.delete('content-length');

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
