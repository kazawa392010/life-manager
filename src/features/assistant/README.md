# AI Assistant (Phase 2 — đã triển khai)

Backend: `netlify/functions/ai-assistant.ts` (gọi Groq thật — xem
`netlify/functions/README.md`).

## Các file ở đây

- `useAssistant.ts` — hook chính cho trang chat (`/assistant`). Xây context
  snapshot, gọi backend, **re-validate action nhận về một lần nữa ở client**
  (phòng thủ nhiều lớp — xem `src/lib/ai/actions.ts`), và thực thi action đã
  được người dùng xác nhận thông qua đúng các hook `useTaskBoard`/`useGoals`
  đã kiểm thử ở Phase 1 (không có đường ghi dữ liệu riêng cho AI).
- `useAiReport.ts` — hook nhẹ, dùng một lần, cho nút "Tạo báo cáo AI" ở
  trang Phân tích (feature 7). Không cần bước xác nhận vì
  `generate_report`/`review_productivity` không ghi dữ liệu.
- `ChatBubble.tsx`, `ActionCard.tsx` — hiển thị tin nhắn và từng action đề
  xuất kèm nút "Áp dụng" riêng.
- `formatAction.ts` — chuyển payload action thành một dòng mô tả ngắn gọn
  tiếng Việt cho người dùng đọc trước khi bấm xác nhận.

## Logic dùng chung với backend

`src/lib/ai/` (ngoài thư mục `features/`, vì cả Netlify function lẫn
frontend đều cần):

- `actions.ts` — allowlist + schema validate (một nguồn duy nhất).
- `context.ts` — xây "context snapshot" rút gọn gửi lên backend.
- `prompt.ts` — system prompt (chỉ dùng ở backend, nhưng để cùng chỗ với
  `context.ts` vì phụ thuộc kiểu `AiContextSnapshot`).
- `applyActions.ts` — map payload đã validate → input chính xác cho
  `DataClient.createTask()`/`createGoal()`/... (các quy tắc fallback, ví dụ
  "weekly" thiếu `daysOfWeek` thì lùi về "one_off", được test đầy đủ).

`src/lib/motivationSignals.ts` (feature 5) — heuristic thuần `detectMotivationDip`,
không gọi AI, chỉ quyết định có hiện banner gợi ý mở trợ lý trên trang "Hôm
nay" hay không.

## Tích hợp ở các trang khác (additive, không đổi hành vi cũ)

- `GoalCard`/`GoalsPage` — nút 🤖 (chỉ hiện khi `onAiBreakdown` được truyền
  vào, mặc định không có) điều hướng sang `/assistant?goal=<id>`, tự gửi câu
  hỏi "chia mục tiêu thành cột mốc nhỏ".
- `TodayPage` — banner mất động lực (ẩn mặc định, chỉ hiện khi
  `detectMotivationDip` trả `dip: true`), điều hướng sang
  `/assistant?prompt=...`.
- `AnalyticsPage` — nút "Tạo báo cáo AI" dùng `useAiReport`.

## Giới hạn đã biết

- Backend function đã có 15 test thật (mock Groq + Supabase, xem
  `tests/aiAssistantFunction.test.ts`), nhưng **chưa** test round-trip với
  `GROQ_API_KEY` thật và mạng Internet thật — xem
  `netlify/functions/README.md` mục "Đã kiểm thử gì, chưa kiểm thử gì".
- `npm run dev` (Vite thuần) không chạy Netlify Functions — cần `netlify
  dev` để thử trợ lý AI cục bộ với key thật.
- Rate limiting phía server chưa có.
