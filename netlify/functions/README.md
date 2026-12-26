# Netlify Functions — trạng thái Phase 3

Thư mục này chứa các Netlify Functions (`netlify.toml` -> `functions =
"netlify/functions"`), gọi được từ frontend qua `/api/<tên-function>` (xem
redirect trong `netlify.toml`).

## `ai-assistant.ts` — AI assistant (Phase 2, đã triển khai thật)

Gọi Groq API thật. Cần các biến môi trường sau trên Netlify (Site settings >
Environment variables), **không bao giờ** đặt tiền tố `VITE_` cho các biến
này (sẽ bị build vào bundle frontend, lộ ra trình duyệt):

- `GROQ_API_KEY` (bắt buộc — thiếu thì function trả 501 rõ ràng, không giả vờ
  hoạt động).
- `GROQ_MODEL` (tùy chọn): model tiêu chuẩn, mặc định
  `openai/gpt-oss-20b`. Dùng cho trò chuyện thường ngày và mọi yêu cầu tạo/sửa
  dữ liệu.
- `GROQ_COMPLEX_MODEL` (tùy chọn): model suy luận sâu, mặc định
  `openai/gpt-oss-120b`. Chỉ dùng khi bộ nhận diện cục bộ phát hiện câu hỏi
  phức tạp và không phải yêu cầu thao tác dữ liệu.
- Bộ nhận diện chạy bằng quy tắc cục bộ, không gọi thêm model để phân loại.
  Nếu model 20B bận, yêu cầu thường ngày không tự nâng lên 120B; với câu hỏi
  phức tạp, 120B có thể dự phòng về 20B.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (tùy chọn, chỉ cần nếu dùng
  Supabase thật). Khi cả hai được đặt, function **bắt buộc** xác thực JWT
  Supabase trong header `Authorization: Bearer <token>` trước khi gọi Groq
  (chặn người lạ dùng ké quota Groq của bạn). Khi không đặt (ví dụ deploy
  chỉ để demo chế độ local), function **bỏ qua bước xác thực** — ghi rõ ở
  đây thay vì giả vờ có xác thực: ở chế độ local không có dữ liệu thật trên
  server để bảo vệ, nhưng quota Groq vẫn có thể bị dùng ké nếu URL function
  bị lộ. Nếu triển khai public, luôn cấu hình Supabase thật hoặc tự thêm cơ
  chế giới hạn truy cập khác.

### Tối ưu token và định tuyến model

- Trò chuyện thường: GPT-OSS 20B, reasoning effort `low`, tối đa 640 token
  đầu ra.
- Thao tác dữ liệu/lập lịch: luôn dùng 20B, reasoning effort `low`, tối đa
  1.200 token; tối đa 5 action và 5 task trong một nhóm lịch.
- Phân tích phức tạp dạng chỉ đọc: GPT-OSS 120B, reasoning effort `medium`,
  tối đa 1.800 token.
- Chỉ gửi 6 tin nhắn lịch sử trước đó, mỗi tin tối đa 1.000 ký tự; không gửi
  trùng câu hiện tại. Context giới hạn còn 20 task, 24 occurrence, 10 goal
  và 5 milestone mỗi goal.
- Với yêu cầu dài hơn 5 thao tác: AI tạo nhóm đầu tiên; nhắn `tiếp tục`
  để đề xuất nhóm tiếp theo. Lịch sử gửi kèm tóm tắt action đã đề xuất/áp
  dụng để tránh tạo lặp mục cũ.
- System prompt giữ phần hướng dẫn ổn định ở đầu, dữ liệu động ở cuối để
  tận dụng Prompt Caching tự động của Groq.

### Kiến trúc: vì sao function KHÔNG tự truy vấn dữ liệu

Function này không bao giờ đọc Supabase hay localStorage để lấy dữ liệu
người dùng. **Frontend** xây sẵn một "context snapshot" đã rút gọn
(`src/lib/ai/context.ts`, dùng đúng `DataClient` đã kiểm thử ở Phase 1) rồi
gửi trong body request. Đây là lựa chọn kiến trúc có chủ đích: cách duy nhất
hoạt động giống hệt nhau ở cả chế độ demo cục bộ (không có backend) lẫn chế
độ Supabase thật, và tránh lặp lại logic truy vấn/nghiệp vụ ở hai nơi (đúng
rủi ro đã ghi trong `PROJECT_STATUS.md` mục "Nợ kỹ thuật" về recurrence
engine). Function chỉ sở hữu: gọi Groq, và kiểm tra JSON Groq trả về.

### `ai_action_security` — allowlist được thi hành thật

- `src/lib/ai/actions.ts` là nơi DUY NHẤT định nghĩa `ALLOWED_AI_ACTIONS` và
  schema từng loại action — cả function này lẫn frontend
  (`src/features/assistant/`) đều import đúng module này, không có bản sao
  thứ hai.
- Mọi JSON Groq trả về được đưa qua `validateAiActionList()` ngay trong
  function này trước khi trả về client — action sai `type` hoặc thiếu
  trường bắt buộc bị loại bỏ (`rejectedActions`), không bao giờ lọt ra ngoài
  dưới dạng action hợp lệ.
- Function **không bao giờ ghi dữ liệu**. Action trả về chỉ là đề xuất; việc
  thực thi (tạo task thật, thêm milestone thật...) xảy ra ở frontend, qua
  đúng `DataClient.createTask()`/`createGoal()`/... đã kiểm thử, và chỉ sau
  khi người dùng bấm xác nhận riêng cho từng action
  (`src/features/assistant/`). Mỗi action được áp dụng sẽ ghi một dòng vào
  `activity_logs` (`source: 'ai'`) làm audit trail.
- Rate limiting thật (chặn spam gọi Groq) **chưa triển khai** — vẫn là việc
  còn lại, xem `REQUIREMENTS_CHECKLIST.md` mục `security`.

### Lỗi được xử lý rõ ràng, không đoán mò

- Thiếu `GROQ_API_KEY` → 501 (chưa cấu hình, không giả vờ hoạt động).
- Groq trả 429/5xx: chỉ câu hỏi phức tạp mới thử dự phòng về model tiêu chuẩn
  20B; câu hỏi thường và thao tác dữ liệu không gọi model 120B dự phòng.
- Groq trả về nội dung không phải JSON hợp lệ (đúng ra phải là JSON vì đã
  bật `response_format: json_object`) → 502, không cố "sửa" hay đoán ý.
- `GROQ_API_KEY` sai (401 từ Groq) → 500 kèm gợi ý kiểm tra cấu hình.

### Đã kiểm thử gì, chưa kiểm thử gì (trung thực)

- **Đã có test tự động** (`tests/aiAssistantFunction.test.ts`, 20 test case, mock
  `fetch` + `@supabase/supabase-js`, không cần key/project thật): method
  không phải POST → 405; thiếu `GROQ_API_KEY` → 501; thiếu `message`/
  `context`/context sai định dạng/message quá dài → 400; JSON hợp lệ từ Groq
  được parse và validate đúng (action sai type bị loại vào
  `rejectedActions`); JSON có bọc ```` ```json ```` được tự động bóc tách;
  định tuyến câu thường/CRUD sang 20B, phân tích phức tạp sang 120B,
  không nâng câu thường lên 120B khi gặp 429, và fallback 120B → 20B;
  Groq 401 → 500 kèm gợi ý; Groq không
  phản hồi được (network lỗi) → 502; Groq trả nội dung không phải JSON → 502
  (không đoán mò); khi `SUPABASE_URL`+`SUPABASE_SERVICE_ROLE_KEY` được cấu
  hình: thiếu header `Authorization` → 401, token không hợp lệ → 401, token
  hợp lệ → cho qua.
- **Chưa test**: round-trip thật với một `GROQ_API_KEY` thật và mạng Internet
  thật (không có key thật trong môi trường tạo ra bản giao này) — vẫn có khả
  năng Groq thay đổi hình dạng response hoặc hành vi `response_format:
  json_object` theo cách các test mock chưa lường trước. Hãy tự thử với key
  thật trước khi dùng cho dữ liệu quan trọng.
- `netlify dev` cần để test function này cục bộ qua trình duyệt thật —
  `npm run dev` (Vite thuần) không proxy `/api/*` tới Netlify Functions, nên
  UI trợ lý sẽ báo lỗi kết nối nếu chỉ chạy `npm run dev`. Đây là giới hạn
  của Vite dev server, không phải lỗi của function.

## `notify-scheduled.ts` — Scheduled Function (Phase 3, đã triển khai thật)

Đăng ký chạy mỗi 15 phút qua `netlify.toml` (`[functions."notify-scheduled"]`,
`schedule = "*/15 * * * *"`, UTC) — **Scheduled Functions chỉ chạy trên site
đã deploy thật trên Netlify**, không chạy khi chỉ `npm run dev` hay
`netlify dev` cục bộ.

Cần các biến môi trường sau trên Netlify (không có cái nào thì trả 501 rõ
ràng, không âm thầm làm "nửa chừng"):

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — bắt buộc. Đây là function
  DUY NHẤT trong dự án tự truy vấn Supabase trực tiếp bằng service-role key,
  vì không có "client" nào đang mở app để build context — khác hẳn
  `ai-assistant.ts` ở trên.
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — bắt buộc để gửi
  Web Push thật. Tạo bằng `npx web-push generate-vapid-keys`. Public key còn
  cần đặt lại (không tiền tố) làm `VITE_VAPID_PUBLIC_KEY` ở frontend — xem
  `.env.example`.

### Vì sao KHÔNG tự định nghĩa lại "thông báo nào đến hạn"

Để tránh lặp lại đúng rủi ro đã ghi trong `PROJECT_STATUS.md` (logic
`recurrence.ts` lệch khỏi RPC SQL `ensure_task_occurrences`), function này
dùng lại CHÍNH XÁC:

- `buildDueNotifications()` từ `src/lib/notificationEngine.ts` — hàm thuần,
  không I/O, được cả frontend (`useNotifications.ts`, polling mỗi 60s khi
  tab đang mở) lẫn function này gọi. Không có bản sao thứ hai của logic
  "upcoming/overdue/quiet hours/wake-up/goal reminder/weekly summary" ở đâu
  khác.
- Các hàm map row Supabase → domain type (`prefsRowToDomain`,
  `taskRowToDomain`, `occRowToDomain`, `goalRowToDomain`,
  `wakeUpLogRowToDomain`) export từ `src/lib/dataClient/supabase.ts` — cùng
  logic mapping dùng ở `SupabaseDataClient` phía client.

Phần RIÊNG của function này: ghi notification mới vào bảng `notifications`
qua `upsert(..., { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true
})` (chỉ những dòng thật sự mới được PostgREST trả về), rồi gửi Web Push
thật bằng thư viện `web-push` tới từng `push_subscriptions` của user đó —
phần duy nhất chỉ backend làm được, vì frontend không có (và không nên có)
VAPID private key.

### Giới hạn đã biết, ghi rõ thay vì giấu

- `USER_BATCH_LIMIT = 200`: mỗi lần chạy chỉ xử lý tối đa 200 dòng
  `user_preferences`. Ở quy mô thật cần thêm con trỏ phân trang (cursor theo
  `updated_at`/id) để đảm bảo mọi user đều được xử lý — **chưa làm**, vì
  ngoài phạm vi số lượng user dự án này hướng tới.
- Lịch chạy mỗi 15 phút nghĩa là một thông báo "đến hạn" có thể hiện muộn
  tới ~15 phút theo thiết kế — function không bao giờ tuyên bố gửi đúng
  từng giây.
- Mỗi user được xử lý tuần tự với `Promise.all` cho 4 truy vấn con (tasks,
  occurrences, goals, wake-up log hôm nay) — lỗi ở một user được ghi vào
  mảng `errors` trong response và không làm hỏng các user khác.
- Lỗi gửi push với `statusCode` 404/410 (subscription đã hết hạn/bị trình
  duyệt thu hồi) → tự xoá khỏi `push_subscriptions`, không coi là lỗi gửi
  thật sự.

### Đã kiểm thử gì

- Logic quyết định "thông báo nào đến hạn" được test đầy đủ và tách biệt ở
  `tests/notificationEngine.test.ts` (15 test case, dùng ngày giờ cố định,
  không phụ thuộc đồng hồ thật).
- Phần riêng của function này — truy vấn Supabase, upsert/dedupe, gọi
  `web-push`, dọn subscription hết hạn, cập nhật `delivery_status`, và cách
  lỗi của một user không làm hỏng các user khác — có test tích hợp ở
  `tests/notifyScheduledFunction.test.ts` (7 test case, mock
  `@supabase/supabase-js` bằng một query-builder giả tối thiểu + mock
  `web-push`, theo đúng pattern của `tests/aiAssistantFunction.test.ts`,
  không cần project/key thật).
- **Chưa test**: gửi Web Push thật tới một trình duyệt thật đang chạy (không
  có hạ tầng/khóa VAPID thật trong môi trường tạo ra bản giao này) — hãy tự
  thử sau khi deploy với cặp khóa VAPID thật trước khi coi đây là đã xác
  nhận hoạt động đầu-cuối.
