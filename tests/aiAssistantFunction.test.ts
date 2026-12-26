import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mocked before the function module is imported so its dynamic
// `await import('@supabase/supabase-js')` resolves to this mock.
const getUserMock = vi.fn();
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: getUserMock } }),
}));

import { __resetAiAssistantRateLimitForTests, handler } from '../netlify/functions/ai-assistant';

const VALID_CONTEXT = {
  today: '2026-12-19',
  timezone: 'Asia/Ho_Chi_Minh',
  tasks: [],
  occurrences: [],
  goals: [],
  motivation: null,
  metrics7d: {
    totalTasks: 0,
    completedTasks: 0,
    notCompletedTasks: 0,
    skippedTasks: 0,
    completionRate: 0,
    postponeCount: 0,
    overdueCount: 0,
    dailyCompletionCounts: [],
    weeklyStabilityScore: 0,
    goalProgressAverage: 0,
    wakeUpConfirmRate: null,
  },
};

function event(body: unknown, headers: Record<string, string> = {}) {
  return { httpMethod: 'POST', headers, body: JSON.stringify(body) };
}

function groqResponse(status: number, content?: string) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({ choices: [{ message: { content } }] }),
    text: async () => (content ? '' : 'upstream error body'),
  } as Response;
}

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
  process.env.GROQ_API_KEY = 'test-key';
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  getUserMock.mockReset();
  // The rate limiter's log is module-level state (deliberately — see
  // ai-assistant.ts), so it otherwise leaks between every test in this file.
  __resetAiAssistantRateLimitForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...ORIGINAL_ENV };
});

describe('ai-assistant handler — request validation', () => {
  it('rejects non-POST methods', async () => {
    const res = await handler({ httpMethod: 'GET', headers: {}, body: null });
    expect(res.statusCode).toBe(405);
  });

  it('returns 501 honestly when GROQ_API_KEY is not configured', async () => {
    delete process.env.GROQ_API_KEY;
    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(501);
    expect(JSON.parse(res.body).error).toMatch(/GROQ_API_KEY/);
  });

  it('rejects a missing message', async () => {
    const res = await handler(event({ context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(400);
  });

  it('rejects malformed JSON body', async () => {
    const res = await handler({ httpMethod: 'POST', headers: {}, body: '{not json' });
    expect(res.statusCode).toBe(400);
  });

  it('rejects a missing/invalid context', async () => {
    const res = await handler(event({ message: 'hi', context: { foo: 'bar' } }));
    expect(res.statusCode).toBe(400);
  });

  it('rejects an over-long message', async () => {
    const res = await handler(event({ message: 'a'.repeat(5000), context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(400);
  });
});

describe('ai-assistant handler — happy path', () => {
  it('parses a valid Groq JSON response and validates its actions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      groqResponse(
        200,
        JSON.stringify({
          reply: 'Đây là đề xuất của tôi.',
          actions: [
            { type: 'create_task', summary: 'Thêm việc', payload: { title: 'Đọc sách' } },
            { type: 'not_a_real_action', payload: {} },
          ],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(event({ message: 'Lập lịch giúp tôi', context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.body);
    expect(data.reply).toBe('Đây là đề xuất của tôi.');
    expect(data.actions).toHaveLength(1);
    expect(data.actions[0].type).toBe('create_task');
    expect(data.rejectedActions).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('strips a markdown code fence around the JSON if the model adds one', async () => {
    const fenced = '```json\n' + JSON.stringify({ reply: 'ok', actions: [] }) + '\n```';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(groqResponse(200, fenced)));
    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).reply).toBe('ok');
  });

  it('falls back to GROQ_FALLBACK_MODEL on a 429 from the primary model, and reports which model answered', async () => {
    process.env.GROQ_MODEL = 'primary-model';
    process.env.GROQ_FALLBACK_MODEL = 'fallback-model';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(groqResponse(429))
      .mockResolvedValueOnce(groqResponse(200, JSON.stringify({ reply: 'ok', actions: [] })));
    vi.stubGlobal('fetch', fetchMock);

    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).modelUsed).toBe('fallback-model');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe('primary-model');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).model).toBe('fallback-model');
  });

  it('returns 500 with a clear message when GROQ_API_KEY is rejected by Groq (401)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(groqResponse(401)));
    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(500);
    expect(JSON.parse(res.body).error).toMatch(/GROQ_API_KEY/);
  });

  it('returns 502 when Groq is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('network down')),
    );
    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(502);
  });

  it('returns 502 instead of guessing when Groq returns non-JSON content despite json_object mode', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(groqResponse(200, 'not json at all')));
    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(502);
  });
});

describe('ai-assistant handler — Supabase auth gate', () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
  });

  it('rejects requests with no Authorization header when Supabase is configured', async () => {
    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }));
    expect(res.statusCode).toBe(401);
    expect(getUserMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid/expired token', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: new Error('bad token') });
    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }, { authorization: 'Bearer bad-token' }));
    expect(res.statusCode).toBe(401);
  });

  it('proceeds to call Groq once the token verifies', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(groqResponse(200, JSON.stringify({ reply: 'ok', actions: [] }))));
    const res = await handler(event({ message: 'hi', context: VALID_CONTEXT }, { authorization: 'Bearer good-token' }));
    expect(res.statusCode).toBe(200);
    expect(getUserMock).toHaveBeenCalledWith('good-token');
  });
});

describe('ai-assistant handler — rate limiting (Phase 4 tech debt)', () => {
  function okEvent(headers: Record<string, string> = {}) {
    return event({ message: 'hi', context: VALID_CONTEXT }, headers);
  }

  it('allows up to the limit from the same client IP, then 429s', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(groqResponse(200, JSON.stringify({ reply: 'ok', actions: [] }))));
    const headers = { 'x-forwarded-for': '203.0.113.9' };

    for (let i = 0; i < 20; i++) {
      const res = await handler(okEvent(headers));
      expect(res.statusCode).toBe(200);
    }
    const blocked = await handler(okEvent(headers));
    expect(blocked.statusCode).toBe(429);
  });

  it('tracks different client IPs independently', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(groqResponse(200, JSON.stringify({ reply: 'ok', actions: [] }))));
    for (let i = 0; i < 20; i++) {
      await handler(okEvent({ 'x-forwarded-for': '203.0.113.9' }));
    }
    // A different IP still has its own fresh budget.
    const res = await handler(okEvent({ 'x-forwarded-for': '198.51.100.1' }));
    expect(res.statusCode).toBe(200);
  });

  it('keys by authenticated user id, not IP, once Supabase auth is configured', async () => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(groqResponse(200, JSON.stringify({ reply: 'ok', actions: [] }))));
    const headers = { authorization: 'Bearer good-token', 'x-forwarded-for': '203.0.113.9' };

    for (let i = 0; i < 20; i++) {
      const res = await handler(okEvent(headers));
      expect(res.statusCode).toBe(200);
    }
    // Same user id, even if (hypothetically) the request came from a
    // different IP — still rate limited, because the key is the user id.
    const blocked = await handler(okEvent({ authorization: 'Bearer good-token', 'x-forwarded-for': '198.51.100.1' }));
    expect(blocked.statusCode).toBe(429);
  });
});
