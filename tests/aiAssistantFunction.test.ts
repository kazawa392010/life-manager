import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetAiAssistantRateLimitForTests,
  classifyRequestComplexity,
  onRequestPost,
} from '../functions/api/ai-assistant';
import { buildTaskCreateInput } from '../src/lib/ai/applyActions';

const VALID_CONTEXT = {
  today: '2026-12-26',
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

const ENV: { GROQ_API_KEY?: string; VITE_SUPABASE_URL: string; VITE_SUPABASE_PUBLISHABLE_KEY: string } = {
  GROQ_API_KEY: 'test-key',
  VITE_SUPABASE_URL: 'https://example.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};

function context(body: unknown, headers: Record<string, string> = {}, env = ENV) {
  return {
    request: new Request('https://life-manager.test/api/ai-assistant', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer good-token', ...headers },
      body: JSON.stringify(body),
    }),
    env,
  };
}

function response(status: number, data: unknown) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function stubGroqFetch(
  groqResponses: Response[],
  authStatus = 200,
) {
  const groqMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    groqResponses.shift() ?? response(500, { error: 'No mocked Groq response' }),
  );
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes('/auth/v1/user')) {
      return response(authStatus, authStatus === 200 ? { id: 'user-1' } : { message: 'invalid token' });
    }
    return groqMock(input, init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return groqMock;
}

function groqOk(reply = 'ok') {
  return response(200, {
    choices: [{ message: { content: JSON.stringify({ reply, actions: [] }) } }],
  });
}

beforeEach(() => {
  __resetAiAssistantRateLimitForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Cloudflare AI Pages Function — validation and authentication', () => {
  it('rejects non-POST requests', async () => {
    const res = await onRequestPost({
      request: new Request('https://life-manager.test/api/ai-assistant', { method: 'GET' }),
      env: ENV,
    });
    expect(res.status).toBe(405);
  });

  it('requires a valid Supabase session before using Groq', async () => {
    const groq = stubGroqFetch([], 401);
    const res = await onRequestPost(context({ message: 'hi', context: VALID_CONTEXT }, { authorization: '' }));
    expect(res.status).toBe(401);
    expect(groq).not.toHaveBeenCalled();
  });

  it('returns 501 when GROQ_API_KEY is not configured', async () => {
    stubGroqFetch([]);
    const res = await onRequestPost(context(
      { message: 'hi', context: VALID_CONTEXT },
      {},
      { ...ENV, GROQ_API_KEY: undefined },
    ));
    expect(res.status).toBe(501);
    expect((await res.json()).error).toMatch(/GROQ_API_KEY/);
  });

  it('rejects a missing message', async () => {
    stubGroqFetch([]);
    const res = await onRequestPost(context({ context: VALID_CONTEXT }));
    expect(res.status).toBe(400);
  });

  it('rejects malformed JSON', async () => {
    stubGroqFetch([]);
    const res = await onRequestPost({
      request: new Request('https://life-manager.test/api/ai-assistant', {
        method: 'POST',
        headers: { authorization: 'Bearer good-token' },
        body: '{not json',
      }),
      env: ENV,
    });
    expect(res.status).toBe(400);
  });

  it('rejects a missing or invalid context', async () => {
    stubGroqFetch([]);
    const res = await onRequestPost(context({ message: 'hi', context: { foo: 'bar' } }));
    expect(res.status).toBe(400);
  });

  it('rejects an over-long message', async () => {
    stubGroqFetch([]);
    const res = await onRequestPost(context({ message: 'a'.repeat(5000), context: VALID_CONTEXT }));
    expect(res.status).toBe(400);
  });
});

describe('Cloudflare AI Pages Function — model routing', () => {
  it('routes ordinary chat to 20B with low reasoning and a small output budget', async () => {
    const groq = stubGroqFetch([groqOk('Chào bạn!')]);
    const res = await onRequestPost(context({ message: 'Chào bạn, hôm nay nên bắt đầu thế nào?', context: VALID_CONTEXT }));
    expect(res.status).toBe(200);
    expect((await res.json()).modelUsed).toBe('openai/gpt-oss-20b');
    expect(groq).toHaveBeenCalledTimes(1);
    const requestBody = JSON.parse(String(groq.mock.calls[0]?.[1]?.body ?? '{}'));
    expect(requestBody.model).toBe('openai/gpt-oss-20b');
    expect(requestBody.reasoning_effort).toBe('low');
    expect(requestBody.include_reasoning).toBe(false);
    expect(requestBody.max_completion_tokens).toBe(2048);
    expect(requestBody.response_format.type).toBe('json_schema');
    expect(requestBody.response_format.json_schema.strict).toBe(true);
  });

  it('retries a Groq schema mismatch as JSON mode and accepts omitted optional task fields', async () => {
    const generatedTask = {
      type: 'create_task',
      summary: 'Tạo công việc dậy sớm',
      payload: {
        title: 'Dậy lúc 03:40',
        kind: 'daily',
        startTime: '03:40',
        dailyDueTime: '03:50',
        priority: 'urgent',
      },
    };
    const groq = stubGroqFetch([
      response(400, {
        error: {
          message: "Generated JSON does not match the expected schema. Please adjust your prompt. See 'failed_generation' for more details. Error: /actions/0/payload missing properties: dueDate, daysOfWeek",
        },
      }),
      response(200, {
        choices: [{
          message: {
            content: JSON.stringify({
              reply: 'Đã tạo công việc dậy sớm.',
              actions: [generatedTask],
            }),
          },
        }],
      }),
    ]);

    const res = await onRequestPost(context({
      message: 'Thêm việc dậy 3h40 sáng hằng ngày cấp độ khẩn cấp hạn báo cáo là 3h50 hằng ngày.',
      context: VALID_CONTEXT,
    }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.actions).toHaveLength(1);
    expect(body.actions[0].payload).toMatchObject({
      title: 'Dậy lúc 03:40',
      kind: 'daily',
      startTime: '03:40',
      dailyDueTime: '03:50',
      priority: 'urgent',
    });
    expect(groq).toHaveBeenCalledTimes(2);

    const strictRequest = JSON.parse(String(groq.mock.calls[0]?.[1]?.body ?? '{}'));
    const recoveryRequest = JSON.parse(String(groq.mock.calls[1]?.[1]?.body ?? '{}'));
    expect(strictRequest.response_format.type).toBe('json_schema');
    expect(recoveryRequest.response_format).toEqual({ type: 'json_object' });

    const taskInput = buildTaskCreateInput(body.actions[0].payload, 'test-user', 'Asia/Ho_Chi_Minh');
    expect(taskInput.kind).toBe('daily');
    expect(taskInput.priority).toBe('urgent');
    expect(taskInput.startTime).toBe('03:40');
    expect(taskInput.recurrence.dailyDueTime).toBe('03:50');
    expect(taskInput.dueDate).toBeNull();
    expect(taskInput.recurrence.daysOfWeek).toBeUndefined();
  });

  it('does not retry unrelated Groq 400 errors as JSON mode', async () => {
    const groq = stubGroqFetch([response(400, { error: { message: 'Invalid request parameter.' } })]);
    const res = await onRequestPost(context({
      message: 'Chào bạn',
      context: VALID_CONTEXT,
    }));
    expect(res.status).toBe(502);
    expect(groq).toHaveBeenCalledTimes(1);
  });

  it('keeps data-changing requests on 20B', async () => {
    const groq = stubGroqFetch([groqOk()]);
    const res = await onRequestPost(context({
      message: 'Hãy lập lịch chi tiết cho tuần này, cân đối ưu tiên và thời gian.',
      context: VALID_CONTEXT,
    }));
    expect(res.status).toBe(200);
    expect((await res.json()).modelUsed).toBe('openai/gpt-oss-20b');
    const requestBody = JSON.parse(String(groq.mock.calls[0]?.[1]?.body ?? '{}'));
    expect(requestBody.model).toBe('openai/gpt-oss-20b');
    expect(requestBody.max_completion_tokens).toBe(4096);
  });

  it('routes complex read-only analysis to 120B', async () => {
    const groq = stubGroqFetch([groqOk('Phân tích...')]);
    const message = 'Phân tích chuyên sâu toàn diện các nguyên nhân, hệ quả và rủi ro của cách phân bổ thời gian hiện tại.';
    const res = await onRequestPost(context({ message, context: VALID_CONTEXT }));
    expect(res.status).toBe(200);
    expect((await res.json()).modelUsed).toBe('openai/gpt-oss-120b');
    const requestBody = JSON.parse(String(groq.mock.calls[0]?.[1]?.body ?? '{}'));
    expect(requestBody.model).toBe('openai/gpt-oss-120b');
    expect(requestBody.reasoning_effort).toBe('medium');
    expect(requestBody.max_completion_tokens).toBe(6144);
  });

  it('falls back from 120B to 20B only for complex requests', async () => {
    const groq = stubGroqFetch([response(429, { error: 'busy' }), groqOk()]);
    const message = 'Phân tích chuyên sâu toàn diện các nguyên nhân, hệ quả và rủi ro của kế hoạch hiện tại.';
    const res = await onRequestPost(context({ message, context: VALID_CONTEXT }));
    expect(res.status).toBe(200);
    expect((await res.json()).modelUsed).toBe('openai/gpt-oss-20b');
    expect(groq).toHaveBeenCalledTimes(2);
    const first = JSON.parse(String(groq.mock.calls[0]?.[1]?.body ?? '{}'));
    const second = JSON.parse(String(groq.mock.calls[1]?.[1]?.body ?? '{}'));
    expect(first.model).toBe('openai/gpt-oss-120b');
    expect(second.model).toBe('openai/gpt-oss-20b');
  });

  it('falls back to 120B when ordinary chat hits a transient 20B limit', async () => {
    const groq = stubGroqFetch([response(429, { error: 'busy' }), groqOk('Đã chuyển model dự phòng')]);
    const res = await onRequestPost(context({ message: 'Chào bạn', context: VALID_CONTEXT }));
    expect(res.status).toBe(200);
    expect((await res.json()).modelUsed).toBe('openai/gpt-oss-120b');
    expect(groq).toHaveBeenCalledTimes(2);
    const first = JSON.parse(String(groq.mock.calls[0]?.[1]?.body ?? '{}'));
    const second = JSON.parse(String(groq.mock.calls[1]?.[1]?.body ?? '{}'));
    expect(first.model).toBe('openai/gpt-oss-20b');
    expect(second.model).toBe('openai/gpt-oss-120b');
  });
});

describe('Cloudflare AI Pages Function — routing classifier and abuse guard', () => {
  it('classifies Vietnamese CRUD and schedule requests as 20B actions', () => {
    expect(classifyRequestComplexity('Hãy tạo ba công việc cho hôm nay.').isActionRequest).toBe(true);
    expect(classifyRequestComplexity('Đặt lịch vào ngày mai.').isActionRequest).toBe(true);
    expect(classifyRequestComplexity('Đánh dấu công việc đã hoàn thành.').isActionRequest).toBe(true);
    expect(classifyRequestComplexity('Sắp xếp lịch công việc cho ngày mai.').isActionRequest).toBe(true);
    expect(classifyRequestComplexity('Lập lịch chi tiết tuần này và tối ưu thời gian.').isComplex).toBe(false);
  });

  it('does not treat an explicitly negated request as permission to write', () => {
    expect(classifyRequestComplexity('Đừng thêm công việc mới, chỉ giải thích cách dùng.').isActionRequest).toBe(false);
    expect(classifyRequestComplexity('Không tạo lịch mới nhé.').isActionRequest).toBe(false);
    expect(classifyRequestComplexity('Tôi không muốn tạo công việc mới.').isActionRequest).toBe(false);
    expect(classifyRequestComplexity('Mình chưa cần thêm việc nào.').isActionRequest).toBe(false);
  });

  it('never claims a task was created when the model returns no valid write action', async () => {
    stubGroqFetch([
      response(200, {
        choices: [{
          message: {
            content: JSON.stringify({
              reply: 'Đã tạo công việc cho bạn!',
              actions: [],
            }),
          },
        }],
      }),
    ]);
    const res = await onRequestPost(context({
      message: 'Hãy tạo một công việc tên Đọc sách cho hôm nay.',
      context: VALID_CONTEXT,
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.actions).toEqual([]);
    expect(body.reply).toContain('Mình chưa tạo hoặc lưu công việc nào');
  });

  it('strips model-generated write actions from ordinary chat responses', async () => {
    const fakeAction = {
      type: 'create_task',
      summary: 'Tạo công việc mới',
      payload: { title: 'Task không được tự ý tạo' },
    };
    stubGroqFetch([
      response(200, {
        choices: [{
          message: {
            content: JSON.stringify({ reply: 'Mình có thể giúp bạn.', actions: [fakeAction] }),
          },
        }],
      }),
    ]);
    const res = await onRequestPost(context({
      message: 'Chào bạn, hôm nay mình nên bắt đầu thế nào?',
      context: VALID_CONTEXT,
    }));
    expect(res.status).toBe(200);
    expect((await res.json()).actions).toEqual([]);
  });

  it('limits each authenticated user to 20 calls per minute in a warm isolate', async () => {
    const groq = stubGroqFetch(Array.from({ length: 20 }, () => groqOk()));
    for (let i = 0; i < 20; i++) {
      const res = await onRequestPost(context({ message: 'hi', context: VALID_CONTEXT }));
      expect(res.status).toBe(200);
    }
    const blocked = await onRequestPost(context({ message: 'hi', context: VALID_CONTEXT }));
    expect(blocked.status).toBe(429);
    expect(groq).toHaveBeenCalledTimes(20);
  });
});
