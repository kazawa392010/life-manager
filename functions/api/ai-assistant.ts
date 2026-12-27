// ===========================================================================
// AI assistant endpoint — Phase 2 (Groq). Replaces the Phase 1 stub.
//
// Architecture note (read before changing this file): this function never
// queries Supabase or localStorage itself. The frontend builds a bounded
// `AiContextSnapshot` (src/lib/ai/context.ts) from data it already has
// loaded — through the exact same DataClient used everywhere else — and
// sends it in the request body. That is a deliberate choice, not an
// oversight: it is the only design that works identically whether the app
// is running in local-demo mode (no backend at all) or against a real
// Supabase project, and it means this function never needs its own copy of
// any query/business logic to drift out of sync with the client (the exact
// failure mode already flagged for the recurrence engine in
// PROJECT_STATUS.md "Nợ kỹ thuật").
//
// What this function DOES own, and re-validates independently of the
// client: the Groq call itself, and turning the model's raw JSON into a
// list of `AiAction`s that are safe for the client to execute — via
// `validateAiActionList` from src/lib/ai/actions.ts, the same allowlist/
// schema module the frontend re-checks again before execution.
// The model's output is NEVER trusted as-is. Mutating actions are returned
// only when the user's message expresses a clear, non-negated write intent.
// ===========================================================================

import { validateAiActionList } from '../../src/lib/ai/actions';
import { buildSystemPrompt } from '../../src/lib/ai/prompt';
import type { AiContextSnapshot } from '../../src/lib/ai/context';

/**
 * Model routing uses 20B for ordinary/actions and 120B for complex analysis.
 * Either supported model can serve as a transient-error fallback.
 */
const DEFAULT_MODEL = 'openai/gpt-oss-20b';
const DEFAULT_COMPLEX_MODEL = 'openai/gpt-oss-120b';
const MAX_ACTIONS_PER_RESPONSE = 5;
const CHAT_MAX_COMPLETION_TOKENS = 2048;
const ACTION_MAX_COMPLETION_TOKENS = 4096;
const COMPLEX_MAX_COMPLETION_TOKENS = 6144;

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';

const TASK_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    description: { type: ['string', 'null'] },
    category: { type: ['string', 'null'] },
    priority: { type: ['string', 'null'], enum: ['low', 'medium', 'high', 'urgent', null] },
    kind: { type: ['string', 'null'], enum: ['one_off', 'daily', 'weekly', 'custom_days', 'date_range', null] },
    scheduledDate: { type: ['string', 'null'] },
    startTime: { type: ['string', 'null'] },
    endTime: { type: ['string', 'null'] },
    estimatedDurationMinutes: { type: ['number', 'null'] },
    dueDate: { type: ['string', 'null'] },
    dailyDueTime: { type: ['string', 'null'] },
    daysOfWeek: { type: ['array', 'null'], items: { type: 'integer' } },
    rangeStart: { type: ['string', 'null'] },
    rangeEnd: { type: ['string', 'null'] },
    requiresEvidence: { type: ['boolean', 'null'] },
  },
  required: ['title', 'description', 'category', 'priority', 'kind', 'scheduledDate', 'startTime', 'endTime', 'estimatedDurationMinutes', 'dueDate', 'dailyDueTime', 'daysOfWeek', 'rangeStart', 'rangeEnd', 'requiresEvidence'],
  additionalProperties: false,
};

const ACTION_PAYLOAD_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: ['string', 'null'] },
    description: { type: ['string', 'null'] },
    category: { type: ['string', 'null'] },
    priority: { type: ['string', 'null'], enum: ['low', 'medium', 'high', 'urgent', null] },
    kind: { type: ['string', 'null'], enum: ['one_off', 'daily', 'weekly', 'custom_days', 'date_range', null] },
    scheduledDate: { type: ['string', 'null'] },
    startTime: { type: ['string', 'null'] },
    endTime: { type: ['string', 'null'] },
    estimatedDurationMinutes: { type: ['number', 'null'] },
    dueDate: { type: ['string', 'null'] },
    dailyDueTime: { type: ['string', 'null'] },
    daysOfWeek: { type: ['array', 'null'], items: { type: 'integer' } },
    rangeStart: { type: ['string', 'null'] },
    rangeEnd: { type: ['string', 'null'] },
    requiresEvidence: { type: ['boolean', 'null'] },
    taskId: { type: ['string', 'null'] },
    occurrenceId: { type: ['string', 'null'] },
    newDate: { type: ['string', 'null'] },
    goalId: { type: ['string', 'null'] },
    timeframe: { type: ['string', 'null'], enum: ['short', 'medium', 'long', null] },
    reason: { type: ['string', 'null'] },
    remindDaily: { type: ['boolean', 'null'] },
    targetDate: { type: ['string', 'null'] },
    status: { type: ['string', 'null'], enum: ['active', 'completed', 'abandoned', 'overdue', null] },
    text: { type: ['string', 'null'] },
    tasks: { type: ['array', 'null'], items: TASK_RESPONSE_SCHEMA },
  },
  required: ['title', 'description', 'category', 'priority', 'kind', 'scheduledDate', 'startTime', 'endTime', 'estimatedDurationMinutes', 'dueDate', 'dailyDueTime', 'daysOfWeek', 'rangeStart', 'rangeEnd', 'requiresEvidence', 'taskId', 'occurrenceId', 'newDate', 'goalId', 'timeframe', 'reason', 'remindDaily', 'targetDate', 'status', 'text', 'tasks'],
  additionalProperties: false,
};

const AI_RESPONSE_FORMAT = {
  type: 'json_schema',
  json_schema: {
    name: 'life_manager_assistant_response',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        actions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['create_task', 'update_task', 'reschedule_task', 'create_goal', 'update_goal', 'create_milestone', 'create_schedule', 'generate_report', 'review_productivity'] },
              summary: { type: 'string' },
              payload: ACTION_PAYLOAD_SCHEMA,
            },
            required: ['type', 'summary', 'payload'],
            additionalProperties: false,
          },
        },
      },
      required: ['reply', 'actions'],
      additionalProperties: false,
    },
  },
};


const ACTION_INTENT_PATTERN =
  /(?:^|[^\p{L}\p{N}_])(?:tạo|thêm|sửa|cập nhật|xóa|xoá|dời|chuyển|hoàn thành|lập lịch|lên lịch|xếp lịch|sắp xếp|chia nhỏ|chia mục tiêu|lưu|thực hiện|thiết lập|đánh dấu|đặt lịch|create|add|update|delete|remove|schedule|reschedule|mark as done)(?=$|[^\p{L}\p{N}_])/iu;

const NEGATED_ACTION_INTENT_PATTERN =
  /(?:đừng|không(?:\s+(?:muốn|cần|nên|được|phải|có\s+ý\s+định))?|chưa(?:\s+(?:muốn|cần|nên))?|khỏi(?:\s+cần)?)\s+(?:(?:là|việc)\s+)?(?:tạo|thêm|sửa|cập nhật|xóa|xoá|dời|chuyển|hoàn thành|lập lịch|lên lịch|xếp lịch|sắp xếp|chia nhỏ|chia mục tiêu|lưu|thực hiện|thiết lập|đánh dấu|đặt lịch|create|add|update|delete|remove|schedule|reschedule|mark as done)(?=$|[^\p{L}\p{N}_])/iu;

const STRONG_COMPLEXITY_PATTERNS = [
  /phân tích\s+(?:chuyên sâu|toàn diện|đa chiều|xu hướng|nguyên nhân|tác động|rủi ro|hiệu quả|dữ liệu)/i,
  /so sánh.{0,140}(?:với|và)/i,
  /thiết kế\s+(?:kiến trúc|giải pháp|hệ thống)/i,
  /đánh giá\s+(?:toàn diện|đa chiều|rủi ro)/i,
  /so sánh.{0,120}(?:ưu điểm|nhược điểm|chi phí|rủi ro|hiệu quả|tác động)/i,
  /xây dựng\s+(?:chiến lược|lộ trình|kiến trúc)/i,
  /giải pháp\s+(?:tổng thể|toàn diện)/i,
  /(?:bài toán|vấn đề)\s+phức tạp/i,
];

const COMPLEXITY_MARKERS = [
  'nguyên nhân', 'hệ quả', 'tác động', 'rủi ro', 'ưu điểm',
  'nhược điểm', 'chi phí', 'trade-off', 'tối ưu', 'chiến lược',
  'kiến trúc', 'lộ trình', 'nhiều yếu tố', 'nhiều điều kiện',
  'nếu', 'ngược lại', 'trong khi',
];

/** CRUD/schedule requests always stay on 20B, even if the wording is long. */
export function classifyRequestComplexity(message: string): {
  isComplex: boolean;
  isActionRequest: boolean;
} {
  const normalized = message.toLocaleLowerCase('vi').trim();
  const isActionRequest = ACTION_INTENT_PATTERN.test(normalized) && !NEGATED_ACTION_INTENT_PATTERN.test(normalized);
  const hasStrongComplexitySignal = STRONG_COMPLEXITY_PATTERNS.some((pattern) => pattern.test(normalized));
  const markerCount = COMPLEXITY_MARKERS.filter((marker) => normalized.includes(marker)).length;
  const hasMultiFactorReasoning = normalized.length >= 260 && markerCount >= 2;

  return {
    isComplex: !isActionRequest && (hasStrongComplexitySignal || hasMultiFactorReasoning),
    isActionRequest,
  };
}

const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_MESSAGES = 6;
const MAX_HISTORY_MESSAGE_LENGTH = 1200;
const MAX_CONTEXT_JSON_BYTES = 32_000; // tighter ceiling for input tokens

interface Env {
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  GROQ_COMPLEX_MODEL?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface RequestBody {
  message?: unknown;
  context?: unknown;
  history?: unknown;
}

function json(statusCode: number, body: unknown): Response {
  return Response.json(body, {
    status: statusCode,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function errorResponse(statusCode: number, error: string) {
  return json(statusCode, { error });
}

/** Minimal shape check — this is not re-deriving the context, only making
 * sure it is the right shape before it gets embedded in the prompt. The
 * real trust boundary is `validateAiActionList` on the model's *output*. */
function isPlausibleContext(ctx: unknown): ctx is AiContextSnapshot {
  if (typeof ctx !== 'object' || ctx === null) return false;
  const c = ctx as Record<string, unknown>;
  return (
    typeof c.today === 'string' &&
    typeof c.timezone === 'string' &&
    Array.isArray(c.tasks) &&
    Array.isArray(c.occurrences) &&
    Array.isArray(c.goals) &&
    typeof c.metrics7d === 'object' &&
    c.metrics7d !== null
  );
}

function sanitizeHistory(raw: unknown): ChatHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ChatHistoryMessage[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const role = (item as Record<string, unknown>).role;
    const content = (item as Record<string, unknown>).content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim()) {
      cleaned.push({ role, content: content.slice(0, MAX_HISTORY_MESSAGE_LENGTH) });
    }
  }
  return cleaned.slice(-MAX_HISTORY_MESSAGES);
}

/** Require a real Supabase session before spending the Groq quota. */
async function verifySupabaseAuth(
  request: Request,
  env: Env,
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  const supabaseUrl = env.VITE_SUPABASE_URL;
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return { ok: false, status: 503, error: 'Cloudflare chưa được cấu hình URL/public key của Supabase.' };
  }

  const authHeader = request.headers.get('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : '';
  if (!token) return { ok: false, status: 401, error: 'Vui lòng đăng nhập để sử dụng trợ lý AI.' };

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: publishableKey,
      },
    });
    if (!response.ok) return { ok: false, status: 401, error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' };
    const user = await response.json() as { id?: unknown };
    if (typeof user.id !== 'string' || !user.id) {
      return { ok: false, status: 401, error: 'Không xác định được tài khoản đăng nhập.' };
    }
    return { ok: true, userId: user.id };
  } catch {
    return { ok: false, status: 502, error: 'Không thể xác thực phiên Supabase lúc này.' };
  }
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20; // per key, per window — generous for a chat UI a human is typing into

const rateLimitLog = new Map<string, number[]>();

/** True if `key` has exceeded the limit; always records the current call
 * either way, so the window is a true sliding window. */
function isRateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (rateLimitLog.get(key) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  recent.push(now);
  rateLimitLog.set(key, recent);
  // Bound memory for a long-lived warm instance seeing many distinct keys —
  // this is a coarse safety valve, not meant to run often in practice.
  if (rateLimitLog.size > 5000) rateLimitLog.clear();
  return recent.length > RATE_LIMIT_MAX_REQUESTS;
}

/** Test-only helper for the module-level best-effort rate limiter. */
export function __resetAiAssistantRateLimitForTests(): void {
  rateLimitLog.clear();
}

async function callGroq(
  model: string,
  systemPrompt: string,
  history: ChatHistoryMessage[],
  message: string,
  apiKey: string,
  options: { reasoningEffort: 'low' | 'medium'; maxCompletionTokens: number },
  responseFormat: typeof AI_RESPONSE_FORMAT | { type: 'json_object' } = AI_RESPONSE_FORMAT,
) {
  return fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      model,
      temperature: 0.3,
      reasoning_effort: options.reasoningEffort,
      // GPT-OSS supports include_reasoning; reasoning_format is not supported
      // by these models. Hide it from the payload/response to keep output lean.
      include_reasoning: false,
      max_completion_tokens: options.maxCompletionTokens,
      response_format: responseFormat,
      messages: [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: message },
      ],
    }),
  });
}

export const onRequestPost = async ({ request, env }: PagesContext): Promise<Response> => {
  if (request.method !== 'POST') {
    return errorResponse(405, 'Method Not Allowed');
  }

  const auth = await verifySupabaseAuth(request, env);
  if (!auth.ok) return errorResponse(auth.status, auth.error);

  const apiKey = env.GROQ_API_KEY;
  if (!apiKey) {
    // Honest Phase-1-style answer: no key configured means AI genuinely
    // isn't available yet, not a fake success.
    return errorResponse(
      501,
      'AI chưa được cấu hình: hãy thêm secret GROQ_API_KEY trong Cloudflare Pages → Settings → Variables and Secrets.',
    );
  }

  const rateLimitKey = `user:${auth.userId}`;
  if (isRateLimited(rateLimitKey)) {
    return errorResponse(429, 'Bạn đang gửi yêu cầu quá nhanh. Vui lòng đợi một chút rồi thử lại.');
  }

  let body: RequestBody;
  try {
    body = await request.json() as RequestBody;
  } catch {
    return errorResponse(400, 'Nội dung yêu cầu không phải JSON hợp lệ.');
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) return errorResponse(400, 'Thiếu nội dung tin nhắn ("message").');
  if (message.length > MAX_MESSAGE_LENGTH) {
    return errorResponse(400, `Tin nhắn quá dài (tối đa ${MAX_MESSAGE_LENGTH} ký tự).`);
  }

  if (!isPlausibleContext(body.context)) {
    return errorResponse(400, 'Thiếu hoặc sai định dạng dữ liệu ngữ cảnh ("context").');
  }
  const contextJson = JSON.stringify(body.context);
  if (new TextEncoder().encode(contextJson).byteLength > MAX_CONTEXT_JSON_BYTES) {
    return errorResponse(400, 'Dữ liệu ngữ cảnh quá lớn. Vui lòng thử lại (ứng dụng sẽ tự rút gọn).');
  }

  const history = sanitizeHistory(body.history);
  const systemPrompt = buildSystemPrompt(body.context as AiContextSnapshot);

  const route = classifyRequestComplexity(message);
  const standardModel = env.GROQ_MODEL || DEFAULT_MODEL;
  const complexModel = env.GROQ_COMPLEX_MODEL || DEFAULT_COMPLEX_MODEL;
  const primaryModel = route.isComplex ? complexModel : standardModel;
  // A simple/action request never escalates to 120B just because 20B is busy.
  // A complex read-only request may fall back to the cheaper standard model.
  const requestOptions = {
    reasoningEffort: route.isComplex ? ('medium' as const) : ('low' as const),
    maxCompletionTokens: route.isComplex
      ? COMPLEX_MAX_COMPLETION_TOKENS
      : route.isActionRequest
        ? ACTION_MAX_COMPLETION_TOKENS
        : CHAT_MAX_COMPLETION_TOKENS,
  };

  const fallbackModel = primaryModel === standardModel ? complexModel : standardModel;
  let response: Response | null = null;
  let modelUsed = primaryModel;
  let responseFormatMode: 'json_schema' | 'json_object' = 'json_schema';

  try {
    response = await callGroq(primaryModel, systemPrompt, history, message, apiKey, requestOptions);
  } catch {
    // A transient network failure gets one attempt on the alternate supported model.
  }

  // Groq has returned HTTP 400 for GPT-OSS schema generations where the model
  // omitted nullable optional fields (for example dueDate/daysOfWeek). Retry
  // that specific failure once in JSON-object mode; our server-side action
  // validators remain the authority for every field before any write occurs.
  if (response && await isGroqSchemaMismatch(response)) {
    responseFormatMode = 'json_object';
    try {
      response = await callGroq(primaryModel, systemPrompt, history, message, apiKey, requestOptions, {
        type: 'json_object',
      });
    } catch {
      response = null;
    }
  }

  const shouldUseFallback =
    !response ||
    response.status === 408 ||
    response.status === 404 ||
    response.status === 429 ||
    response.status >= 500;

  if (shouldUseFallback && fallbackModel && fallbackModel !== primaryModel) {
    try {
      const fallbackOptions = {
        reasoningEffort: 'low' as const,
        maxCompletionTokens: route.isActionRequest ? ACTION_MAX_COMPLETION_TOKENS : CHAT_MAX_COMPLETION_TOKENS,
      };
      const fallbackResponse = responseFormatMode === 'json_object'
        ? await callGroq(fallbackModel, systemPrompt, history, message, apiKey, fallbackOptions, { type: 'json_object' })
        : await callGroq(fallbackModel, systemPrompt, history, message, apiKey, fallbackOptions);
      response = fallbackResponse;
      modelUsed = fallbackModel;
    } catch {
      response = null;
    }
  }

  if (!response) {
    return errorResponse(502, 'Không thể kết nối Groq sau khi đã thử model dự phòng. Vui lòng thử lại sau.');
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    if (response.status === 401) {
      return errorResponse(500, 'GROQ_API_KEY không hợp lệ. Kiểm tra secret trong Cloudflare Pages.');
    }
    if (response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : null;
      const message = seconds
        ? `Groq đang giới hạn tạm thời. Hãy thử lại sau ${seconds} giây.`
        : 'Groq đang giới hạn tạm thời. Hãy thử lại sau ít phút.';
      return json(429, { error: message, retryAfterSeconds: seconds });
    }
    return errorResponse(502, `Groq API trả lỗi (${response.status}): ${detail.slice(0, 300) || 'không rõ nguyên nhân'}`);
  }

  let completion: unknown;
  try {
    completion = await response.json();
  } catch {
    return errorResponse(502, 'Groq API trả về dữ liệu không hợp lệ (không phải JSON).');
  }

  const rawContent = extractMessageContent(completion);
  if (rawContent === null) {
    return errorResponse(502, 'Groq không trả nội dung hoàn chỉnh. Có thể lượt suy luận đã chạm giới hạn token; hãy gửi yêu cầu ngắn hơn.');
  }

  let parsed: { reply?: unknown; actions?: unknown };
  try {
    parsed = JSON.parse(stripCodeFence(rawContent));
  } catch {
    // Honest failure instead of guessing what the model meant.
    return errorResponse(502, 'AI trả về nội dung không đúng định dạng JSON yêu cầu. Vui lòng thử lại.');
  }

  const modelReply = typeof parsed.reply === 'string' && parsed.reply.trim()
    ? parsed.reply.trim()
    : '(AI không trả lời nội dung văn bản.)';
  const validated = validateAiActionList(parsed.actions, MAX_ACTIONS_PER_RESPONSE);
  // Keep write actions separate from narrative-only actions. A model-generated
  // success sentence is not evidence that a row was actually written.
  const readOnlyActions = validated.actions.filter(
    (action) => action.type === 'generate_report' || action.type === 'review_productivity',
  );
  const writeActions = validated.actions.filter(
    (action) => action.type !== 'generate_report' && action.type !== 'review_productivity',
  );
  const actions = route.isActionRequest ? writeActions : readOnlyActions;
  const rejections = route.isActionRequest ? validated.rejections : [];

  // Never let the model claim "created/saved" when it returned no executable
  // write. The client will confirm success only after DataClient returns a
  // persisted record from Supabase.
  const reply = route.isActionRequest && actions.length === 0
    ? 'Mình chưa tạo hoặc lưu công việc nào vì AI chưa trả về thao tác hợp lệ. Dữ liệu của bạn chưa bị thay đổi. Hãy gửi lại yêu cầu ngắn gọn, nêu tên công việc và ngày/giờ cần lưu.'
    : modelReply;

  return json(200, { reply, actions, rejectedActions: rejections, modelUsed });
};

async function isGroqSchemaMismatch(response: Response): Promise<boolean> {
  if (response.status !== 400) return false;
  const detail = await response.clone().text().catch(() => '');
  return /Generated JSON does not match the expected schema|failed_generation|jsonschema:.*does not validate/i.test(detail);
}

function extractMessageContent(completion: unknown): string | null {
  if (typeof completion !== 'object' || completion === null) return null;
  const choices = (completion as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as Record<string, unknown>;
  const msg = first.message as Record<string, unknown> | undefined;
  const content = msg?.content;
  if (first.finish_reason === 'length') return null;
  return typeof content === 'string' && content.trim() ? content : null;
}

function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}
