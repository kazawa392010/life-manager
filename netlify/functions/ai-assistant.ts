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
// list of `AiAction`s that are safe to show the user — via
// `validateAiActionList` from src/lib/ai/actions.ts, the same allowlist/
// schema module the frontend re-checks again before executing anything.
// The model's output is NEVER trusted as-is, and no action is ever executed
// here — every action is returned to the client as a *proposal* that
// requires the user's explicit approval before any DataClient write happens.
// ===========================================================================

import { validateAiActionList } from '../../src/lib/ai/actions';
import { buildSystemPrompt } from '../../src/lib/ai/prompt';
import type { AiContextSnapshot } from '../../src/lib/ai/context';

/** Verified against https://console.groq.com/docs/models and
 * https://console.groq.com/docs/deprecations on 2026-12-19. At that date,
 * Groq had retired llama-3.3-70b-versatile and llama-3.1-8b-instant
 * (shutdown 2026-08-16) in favor of the openai/gpt-oss family. Re-verify
 * before changing these — Groq's lineup changes often, which is exactly why
 * GROQ_MODEL / GROQ_FALLBACK_MODEL below always override these if set. */
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const DEFAULT_FALLBACK_MODEL = 'openai/gpt-oss-20b';

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';

const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_MESSAGES = 12;
const MAX_HISTORY_MESSAGE_LENGTH = 4000;
const MAX_CONTEXT_JSON_BYTES = 80_000; // keeps the prompt (and Groq token usage) bounded

interface NetlifyEvent {
  httpMethod: string;
  headers: Record<string, string | undefined>;
  body: string | null;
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

function json(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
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

/** Verifies the Supabase JWT in `Authorization: Bearer <token>` when the
 * deployment is actually wired to a real Supabase project. If
 * SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY are not configured (e.g. a
 * local-demo-only deployment with no real backend/user data to protect),
 * this is intentionally skipped — documented honestly in
 * netlify/functions/README.md rather than pretending to authenticate. */
async function verifySupabaseAuthIfConfigured(
  event: NetlifyEvent,
): Promise<{ ok: true; userId: string | null } | { ok: false; status: number; error: string }> {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) return { ok: true, userId: null };

  const authHeader = event.headers['authorization'] ?? event.headers['Authorization'];
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : undefined;
  if (!token) return { ok: false, status: 401, error: 'Thiếu token xác thực (Authorization: Bearer <token>).' };

  try {
    // Dynamic import keeps this dependency-light when Supabase isn't configured.
    const { createClient } = await import('@supabase/supabase-js');
    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return { ok: false, status: 401, error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' };
    return { ok: true, userId: data.user.id };
  } catch {
    return { ok: false, status: 500, error: 'Không thể xác thực người dùng lúc này.' };
  }
}

// ---------------------------------------------------------------------------
// Rate limiting (Phase 4 tech debt). Best-effort only: a Netlify Function's
// module scope only lives as long as its underlying Lambda instance stays
// warm, and a busy deployment runs several instances in parallel — there is
// no shared state between them. So this catches a single client hammering
// one warm instance (the most common real abuse pattern: a buggy retry
// loop, or a script someone left running), but is NOT a guarantee against a
// distributed attacker. A real guarantee needs shared state (a Supabase
// table keyed by user_id with a request timestamp column, or an
// Upstash/Redis-backed limiter) — out of scope for this project's current
// single-small-Lambda deployment, but worth knowing if usage ever grows
// past "a handful of people's personal task manager".
// ---------------------------------------------------------------------------
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20; // per key, per window — generous for a chat UI a human is typing into

const rateLimitLog = new Map<string, number[]>();

function clientIp(event: NetlifyEvent): string {
  // x-nf-client-connection-ip is Netlify's own (hard to spoof) header; fall
  // back to the standard proxy header, then to a constant that makes the
  // limiter effectively global rather than throwing on a missing header.
  const header = event.headers['x-nf-client-connection-ip'] ?? event.headers['x-forwarded-for'];
  return header ? header.split(',')[0].trim() : 'unknown';
}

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

/** Test-only: the module-level log otherwise persists for the whole test
 * file (one warm "instance"), same as it would across requests in a real
 * warm Lambda — see tests/aiAssistantFunction.test.ts. */
export function __resetAiAssistantRateLimitForTests(): void {
  rateLimitLog.clear();
}

async function callGroq(model: string, systemPrompt: string, history: ChatHistoryMessage[], message: string, apiKey: string) {
  return fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: message },
      ],
    }),
  });
}

export async function handler(event: NetlifyEvent) {
  if (event.httpMethod !== 'POST') {
    return errorResponse(405, 'Method Not Allowed');
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    // Honest Phase-1-style answer: no key configured means AI genuinely
    // isn't available yet, not a fake success.
    return errorResponse(
      501,
      'AI assistant chưa được cấu hình: thiếu GROQ_API_KEY trên server. Xem netlify/functions/README.md để biết cách bật Phase 2.',
    );
  }

  const auth = await verifySupabaseAuthIfConfigured(event);
  if (!auth.ok) return errorResponse(auth.status, auth.error);

  const rateLimitKey = auth.userId ? `user:${auth.userId}` : `ip:${clientIp(event)}`;
  if (isRateLimited(rateLimitKey)) {
    return errorResponse(429, 'Bạn đang gửi yêu cầu quá nhanh. Vui lòng đợi một chút rồi thử lại.');
  }

  let body: RequestBody;
  try {
    body = event.body ? JSON.parse(event.body) : {};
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
  if (Buffer.byteLength(contextJson, 'utf8') > MAX_CONTEXT_JSON_BYTES) {
    return errorResponse(400, 'Dữ liệu ngữ cảnh quá lớn. Vui lòng thử lại (ứng dụng sẽ tự rút gọn).');
  }

  const history = sanitizeHistory(body.history);
  const systemPrompt = buildSystemPrompt(body.context as AiContextSnapshot);

  const primaryModel = process.env.GROQ_MODEL || DEFAULT_MODEL;
  const fallbackModel = process.env.GROQ_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;

  let response: Response;
  let modelUsed = primaryModel;
  try {
    response = await callGroq(primaryModel, systemPrompt, history, message, apiKey);
    if ((response.status === 429 || response.status >= 500) && fallbackModel !== primaryModel) {
      modelUsed = fallbackModel;
      response = await callGroq(fallbackModel, systemPrompt, history, message, apiKey);
    }
  } catch {
    return errorResponse(502, 'Không thể kết nối tới Groq API lúc này. Vui lòng thử lại sau.');
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    if (response.status === 401) {
      return errorResponse(500, 'GROQ_API_KEY không hợp lệ. Vui lòng kiểm tra lại cấu hình trên Netlify.');
    }
    if (response.status === 429) {
      return errorResponse(429, 'Groq API đang quá tải (đã thử cả model dự phòng). Vui lòng thử lại sau ít phút.');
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
    return errorResponse(502, 'Không tìm thấy nội dung trả lời từ Groq API trong phản hồi.');
  }

  let parsed: { reply?: unknown; actions?: unknown };
  try {
    parsed = JSON.parse(stripCodeFence(rawContent));
  } catch {
    // Honest failure instead of guessing what the model meant.
    return errorResponse(502, 'AI trả về nội dung không đúng định dạng JSON yêu cầu. Vui lòng thử lại.');
  }

  const reply = typeof parsed.reply === 'string' && parsed.reply.trim() ? parsed.reply.trim() : '(AI không trả lời nội dung văn bản.)';
  const { actions, rejections } = validateAiActionList(parsed.actions);

  return json(200, { reply, actions, rejectedActions: rejections, modelUsed });
}

function extractMessageContent(completion: unknown): string | null {
  if (typeof completion !== 'object' || completion === null) return null;
  const choices = (completion as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as Record<string, unknown>;
  const msg = first.message as Record<string, unknown> | undefined;
  const content = msg?.content;
  return typeof content === 'string' ? content : null;
}

function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}
