# PROJECT_STATUS — Hành Trình (Life Manager)

Cập nhật lần cuối: 26/12/2026 — chuyển hạ tầng chạy thật sang Cloudflare.

## Tóm tắt hiện tại

- Frontend và API chạy trên **Cloudflare Pages + Pages Functions**. Production
  build/deploy đã thành công; không còn proxy hay Netlify Function trong
  source đang chạy.
- Supabase vẫn là database, Auth và Storage. URL + publishable key đã được
  cấu hình cho build frontend và runtime Functions.
- Trợ lý AI gọi Groq trực tiếp từ Pages Function: 20B cho chat/thao tác dữ
  liệu; 120B chỉ cho phân tích phức tạp dạng chỉ đọc.
- Cloudflare Worker `life-manager-notify-cron` đã được tạo và lên lịch mỗi
  15 phút, gọi Pages Function được bảo vệ bằng secret.
- **AI production chưa hoạt động cho tới khi thêm secret `GROQ_API_KEY`**
  vào Cloudflare Pages. Key cũ trên Netlify là secret bị che và không thể
  chuyển tự động.
- **Push nền chưa sẵn sàng:** cần thêm `SUPABASE_SERVICE_ROLE_KEY` và bộ
  VAPID keys vào Cloudflare. Trung tâm thông báo trong app vẫn giữ nguyên.

Các mục Phase 2/3 phía dưới ghi lại lịch sử triển khai ban đầu (khi backend
còn dùng Netlify); chúng không còn là hướng dẫn kiến trúc/deploy hiện tại.

## Đã hoàn thành (Phase 1)

### Hạ tầng & kiến trúc
- Khởi tạo dự án Vite + React + TypeScript + Tailwind, cấu trúc thư mục đầy đủ.
- `DataClient` interface (`src/lib/dataClient/types.ts`) trừu tượng hóa toàn
  bộ truy cập dữ liệu — `LocalDataClient` (localStorage) và
  `SupabaseDataClient` cùng implement interface này, app chọn tự động theo
  biến môi trường (`src/lib/dataClient/index.ts`).
- Database schema đầy đủ (`supabase/migrations/0001_init.sql`): profiles,
  user_preferences, tasks, task_occurrences, task_evidence, goals,
  goal_milestones, motivation_profiles, motivation_images, daily_checkins,
  wake_up_logs, activity_logs, analytics_reports, notifications,
  push_subscriptions.
- RLS đầy đủ cho mọi bảng (`supabase/policies/rls.sql`) + storage policies
  cho 2 bucket private (`supabase/policies/storage.sql`).
- Authentication: chế độ demo cục bộ (không cần tài khoản) + form đăng
  nhập/đăng ký email-password khi Supabase được cấu hình.
- Dark/Light mode + 4 theme (Đại dương, Bầu trời, Vũ trụ, Rừng) với trang trí
  nền nhẹ, tôn trọng `prefers-reduced-motion`. Custom background (ảnh nền tự
  chọn) — UI tải ảnh + chỉnh vị trí/phóng to/blur/overlay hoàn thành ở
  Phase 4, xem mục riêng bên dưới.
- Responsive: sidebar trên desktop, bottom nav trên mobile.

### Quản lý công việc (feature 1, 2)
- Đầy đủ 5 loại lặp lại: một lần, hằng ngày, hằng tuần, theo thứ tùy chọn,
  theo khoảng thời gian.
- Recurrence engine thuần (`src/lib/recurrence.ts`) tách biệt task TEMPLATE
  và TaskOccurrence — **đã kiểm thử chống trùng bản ghi** (11 test trong
  `tests/recurrence.test.ts` + test tích hợp trong `tests/localDataClient.test.ts`
  xác nhận gọi `ensureAndListOccurrences` nhiều lần không tạo trùng, và sửa
  một occurrence không ảnh hưởng occurrence khác).
  Lưu ý: RPC SQL (`ensure_task_occurrences`) hiện triển khai lại logic này
  bằng SQL thuần, song song với bản TypeScript — xem mục "Nợ kỹ thuật" vì đây
  là rủi ro trùng lặp logic cần theo dõi (chưa đụng tới ở Phase 3, không liên
  quan phạm vi thông báo).
- Các view: Hôm nay, Ngày mai, Tuần này, Lịch tháng (chọn ngày xem chi tiết),
  Chưa hoàn thành, Lịch sử.
- Sửa, xóa (soft-delete/archive để giữ lịch sử), sao chép, dời lịch, đổi độ
  ưu tiên.
- Xác nhận hoàn thành: ghi chú, chụp ảnh bằng camera (`capture="environment"`),
  chọn ảnh từ thiết bị, xem trước, validate dung lượng (tối đa 8MB) và định
  dạng trước khi tải lên. Ảnh được lưu (upload) **trước khi** occurrence được
  đánh dấu hoàn thành — không hiển thị thành công giả.
  Lưu ý: nén ảnh phía client trước khi tải lên **chưa triển khai** (ảnh gốc
  được tải thẳng lên, chỉ giới hạn dung lượng) — Phase 4.

### Tổng kết cuối ngày (feature 3)
- Modal tổng kết: liệt kê công việc chưa xác nhận trong ngày, cho xác nhận
  từng cái (Hoàn thành/Chưa hoàn thành/Bỏ qua/Hoãn) — **không tự động** đánh
  dấu bất kỳ trạng thái nào nếu người dùng không chọn.
- Checkbox "Hôm nay tôi chưa hoàn thành được công việc nào."
- Ghi chú thành tựu + ghi chú cá nhân, lưu lịch sử đầy đủ, xem lại trong
  trang Tổng kết.
- Giờ tổng kết tùy chỉnh (Cài đặt) — **nay đã có nhắc tự động thật** (Phase 3):
  thông báo `daily_review` và `unconfirmed_tasks` được tính bởi
  `buildDueNotifications()` (`src/lib/notificationEngine.ts`) và gửi thật qua
  trung tâm thông báo trong app + Web Push.

### Mục tiêu (feature 4)
- CRUD mục tiêu, 3 loại thời hạn (ngắn/trung/dài hạn), lý do thực hiện, độ ưu
  tiên, hạn hoàn thành, nhắc mỗi ngày (cờ `remindDaily` — **nay đã gửi thông
  báo thật theo cờ này**, Phase 3: danh mục `goal_reminder`/`goal_deadline`).
- Cột mốc (milestones): thêm/sửa/xóa/đánh dấu hoàn thành, tiến độ mục tiêu
  **tự tính** theo % cột mốc hoàn thành (`src/lib/goalProgress.ts`, có unit
  test riêng), không bịa số.
  AI tự động chia mục tiêu lớn thành các cột mốc nhỏ — **đã có ở Phase 2**:
  nút 🤖 trên thẻ mục tiêu (hoặc chọn mục tiêu trong trang Trợ lý AI) gửi
  yêu cầu, AI đề xuất danh sách cột mốc, người dùng bấm "Áp dụng" từng cái
  (không tự động ghi).
- Cảnh báo quá hạn / sắp đến hạn hiển thị trực tiếp trên thẻ mục tiêu (so
  sánh ngày, không cần AI) **và nay cũng có thông báo chủ động** (`goal_deadline`,
  bắt đầu từ `GOAL_DEADLINE_WARNING_DAYS = 3` ngày trước hạn, tiếp tục mỗi
  ngày nếu đã quá hạn).

### Động lực (feature 5)
- Hồ sơ động lực: 6 trường văn bản (ước mơ, hình mẫu bản thân, mục tiêu lớn
  nhất, lý do cố gắng, giá trị cá nhân, điều tự nhắc nhở).
- Vision Board: thêm ảnh, kéo-thả đổi vị trí (con trỏ/chạm), thêm/sửa chú
  thích, xóa ảnh.
  AI chủ động nhắc động lực khi phát hiện trì hoãn/mất động lực — **đã có ở
  Phase 2**, nhưng theo nghĩa thận trọng: một heuristic thuần, miễn phí,
  tức thì (`detectMotivationDip` trong `src/lib/motivationSignals.ts`, có
  unit test) kiểm tra số liệu analytics 7 ngày gần nhất (tỷ lệ hoàn thành,
  số quá hạn, độ ổn định) và chỉ **hiện một banner gợi ý** trên trang "Hôm
  nay" — không tự động gọi AI (tránh tốn phí Groq ngoài ý muốn người dùng).
  Người dùng bấm vào banner mới thực sự mở trợ lý và nhận lời động viên
  (dựa trên hồ sơ động lực của chính họ).

### Chế độ thức dậy nâng cao (feature 6 — Phase 3, đã triển khai thật)
- `src/features/wakeup/useWakeUp.ts`: tính `isDue` (bật, chưa xác nhận hôm
  nay, trong khoảng `expectedTime`..`expectedTime + confirmWindowMinutes`),
  tự cập nhật mỗi 60 giây để không cần tải lại trang.
- `src/lib/wakeupChallenge.ts`: thử thách nhỏ **thuần, tất định** (seed theo
  ngày + số lần thử, dùng PRNG mulberry32 — không cần thư viện/API ngoài),
  3 loại: tính toán (`math`), chuỗi số (`sequence`), nhận diện quy luật
  (`pattern`). Có 7 unit test (`tests/wakeupChallenge.test.ts`) xác nhận tính
  tất định, tự nhất quán (đáp án luôn nằm trong lựa chọn với `pattern`,
  không trùng lựa chọn), và `checkChallengeAnswer` khoan dung khoảng
  trắng/hoa-thường nhưng vẫn từ chối đáp án sai.
- `src/features/wakeup/WakeUpModal.tsx` + `WakeUpGate.tsx`: `WakeUpGate` là
  một **banner không chặn** (không phải modal ép buộc không thể đóng) —
  đúng triết lý UI "không ép buộc âm thầm" của dự án — hiện nút "Xác nhận"
  (mở `WakeUpModal` với thử thách) và, nếu `snoozeAllowed`, nút "Để sau 10
  phút". Mounted toàn cục trong `AppLayout`.
- Kết quả xác nhận được ghi thật vào `WakeUpLog` qua
  `DataClient.saveWakeUpLog`/`getWakeUpLogForDate` (cả 2 implementation).
- Cài đặt (Settings) đã mở rộng: `confirmWindowMinutes` (số phút), độ khó
  thử thách (`challengeDifficulty`, chọn nút), `snoozeAllowed` (checkbox).
- Trang Phân tích nay hiển thị **tỷ lệ xác nhận thức dậy thật**
  (`AnalyticsPage.tsx` gọi `dataClient.listWakeUpLogs` và truyền vào
  `computeAnalytics` — tham số thứ 5 này đã có sẵn từ Phase 1 nhưng chưa ai
  dùng tới, nay được dùng thật).

### Hệ thống thông báo (feature 9 — Phase 3, đã triển khai thật)
- **Một nguồn logic duy nhất, dùng chung client/server**:
  `buildDueNotifications()` (`src/lib/notificationEngine.ts`, hàm thuần,
  không I/O) quyết định thông báo nào đến hạn — dùng bởi cả
  `useNotifications.ts` (poll mỗi 60s khi tab đang mở) lẫn
  `netlify/functions/notify-scheduled.ts` (chạy định kỳ dù không ai mở app).
  Cố tình thiết kế vậy để không lặp lại đúng rủi ro đã ghi ở recurrence
  engine (xem "Nợ kỹ thuật"). 15 unit test
  (`tests/notificationEngine.test.ts`) dùng ngày giờ cố định, bao phủ: giờ
  yên tĩnh (kể cả vắt qua nửa đêm), từng trong 8 danh mục thông báo (sắp đến
  giờ, quá hạn, nhắc tổng kết, còn việc chưa xác nhận, nhắc thức dậy, nhắc
  mục tiêu, mục tiêu sắp/đã quá hạn, tổng kết tuần chỉ vào Chủ nhật), và bật
  tắt từng danh mục theo `NotificationPreferences`.
- **Trung tâm thông báo trong ứng dụng** (`src/features/notifications/`):
  `useNotifications.ts` poll + ghi `notifications` (idempotent theo
  `dedupeKey` qua `createNotificationIfAbsent`) + hiện `Notification` trình
  duyệt ở foreground nếu đã cấp quyền; `NotificationBell.tsx` (chuông +
  badge chưa đọc + panel + "đánh dấu đã đọc tất cả"), mounted trong
  `AppLayout`. Hoạt động ngay ở chế độ demo, không cần hạ tầng ngoài.
- **Web Push thật** (`usePushSubscription.ts`): luồng đăng ký/hủy thật qua
  `PushManager.subscribe()`/`getSubscription()`, lưu vào
  `push_subscriptions` qua `DataClient.savePushSubscription`. 4 trạng thái
  rõ ràng: `unsupported` | `no-key-configured` | `unsubscribed` |
  `subscribed` — không giả vờ hoạt động khi thiếu `VITE_VAPID_PUBLIC_KEY`.
- **Service Worker thật** (`src/sw.ts`, build bằng `vite-plugin-pwa` chiến
  lược `injectManifest` thay vì `generateSW` trước đây — cần để có thể viết
  tay `push`/`notificationclick` handler): lắng nghe `push` (parse payload
  qua `src/lib/pushPayload.ts`, có 8 unit test cho mọi trường hợp — payload
  hỏng/thiếu field không bao giờ làm crash, luôn fallback về thông báo
  chung), `notificationclick` (focus tab có sẵn hoặc mở tab mới đúng route
  theo danh mục). `public/sw.js` (stub tài liệu của Phase 1/2) **đã xóa** vì
  không còn cần — service worker thật giờ do `vite-plugin-pwa` sinh ra từ
  `src/sw.ts` lúc build (đã verify bằng cách build thật và đọc `dist/sw.js`
  trước/sau khi xóa stub, không có xung đột).
- **Netlify Scheduled Function thật** (`netlify/functions/notify-scheduled.ts`,
  đăng ký trong `netlify.toml` chạy mỗi 15 phút): là nơi DUY NHẤT trong app
  tự truy vấn Supabase trực tiếp (service-role key) — vì không có "client"
  nào đang mở app để xây context. Dùng lại chính xác `buildDueNotifications`
  + các hàm map row→domain đã export từ `src/lib/dataClient/supabase.ts`
  (không định nghĩa lại logic). Ghi notification mới (upsert chống trùng
  theo `user_id,dedupe_key`), gửi Web Push thật qua thư viện `web-push` tới
  mọi subscription của user, tự xóa subscription đã hết hạn (404/410), cập
  nhật `delivery_status`. Thiếu bất kỳ biến môi trường nào
  (`SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/`VAPID_PUBLIC_KEY`/
  `VAPID_PRIVATE_KEY`/`VAPID_SUBJECT`) → trả 501 rõ ràng, không âm thầm làm
  nửa chừng. 7 test tích hợp (`tests/notifyScheduledFunction.test.ts`, mock
  `@supabase/supabase-js` + `web-push`) xác nhận: cổng 501 khi thiếu cấu
  hình, không tạo/gửi gì khi không có gì đến hạn, tạo + gửi + đánh dấu
  `delivery_status: 'sent'` khi có, tự xóa subscription hết hạn (410) thay
  vì tính là gửi thất bại, phân biệt lỗi gửi thật (khác 404/410), và lỗi
  truy vấn của một user không làm hỏng các user khác.
- **Giới hạn đã biết, ghi rõ** (xem thêm "Nợ kỹ thuật"): `USER_BATCH_LIMIT =
  200` mỗi lần chạy — chưa có con trỏ phân trang cho quy mô lớn hơn; lịch 15
  phút nghĩa là thông báo có thể hiện muộn tới ~15 phút theo thiết kế, không
  bao giờ tuyên bố đúng giờ tuyệt đối.
- Cài đặt (Settings): checkbox bật/tắt từng danh mục trong 9 danh mục, giờ
  bắt đầu/kết thúc "giờ yên tĩnh", và phần đăng ký Web Push với thông báo
  trạng thái trung thực.

### Phân tích (feature 7)
- Chọn khoảng thời gian: Hôm nay, 7 ngày, 30 ngày, Tuần này, Tháng này.
- Toàn bộ số liệu được **tính bằng code thuần** (`src/lib/analytics.ts`, có
  unit test), không có số liệu nào do AI tạo ra: tổng công việc, hoàn thành,
  chưa hoàn thành, bỏ qua, tỷ lệ hoàn thành, số lần hoãn, số quá hạn, biểu đồ
  hoàn thành theo ngày, độ ổn định theo tuần (dựa trên độ lệch chuẩn), tiến
  độ mục tiêu trung bình, và **nay có thêm tỷ lệ xác nhận thức dậy thật**
  (Phase 3, xem mục feature 6 ở trên).
  Lưu ý còn lại: "thời gian thực tế so với dự kiến" vẫn chưa có UI thu thập
  `actualStart`/`actualEnd` một cách có hệ thống — để Phase 4.
- Báo cáo AI tường thuật số liệu (tổng quan, điểm cần cải thiện, nguyên nhân,
  giải pháp...) — **đã có ở Phase 2**: nút "Tạo báo cáo AI" trong trang Phân
  tích. AI chỉ được phép **tường thuật** đúng số liệu đã tính bằng code ở
  trên (ép buộc trong system prompt — xem `src/lib/ai/prompt.ts`), không
  được tự tính lại hay bịa số liệu khác. Không cần bước xác nhận vì đây là
  nội dung chỉ đọc, không ghi dữ liệu.

### Giao diện
- Dark mode mặc định + Light mode, 4 theme trực quan, trang trí cảnh nhẹ
  (sóng/mây/sao/lá) bằng SVG/CSS thuần (không tải ảnh ngoài), animation nhẹ,
  tôn trọng `prefers-reduced-motion`.
- Responsive đầy đủ: sidebar (desktop) / bottom nav (mobile), modal full
  width trên mobile.

### PWA
- `manifest.webmanifest` + icon SVG (192/512/maskable).
- `vite-plugin-pwa` tạo service worker thật khi build, chiến lược
  `injectManifest` (Phase 3 — đổi từ `generateSW` để hỗ trợ `push`/
  `notificationclick` viết tay trong `src/sw.ts`): xác nhận trong log build
  ("PWA v0.20.5 ... mode injectManifest ... files generated: dist/sw.js").
- `public/sw.js` (stub tài liệu Phase 1/2) **đã xóa ở Phase 3** — không còn
  cần, xem mục thông báo ở trên.

### Testing (tổng cộng sau Phase 3)
- **129 unit test** (Vitest, 16 file test), tất cả pass — xác nhận bằng
  `npm run test`. 47 test mới ở Phase 3, 6 file:
  - `tests/notificationEngine.test.ts` (15): logic "thông báo nào đến hạn".
  - `tests/wakeupChallenge.test.ts` (7): thử thách thức dậy thuần/tất định.
  - `tests/pushPayload.test.ts` (8): parse payload push + chọn route +
    build notification cho service worker, không bao giờ throw.
  - `tests/dates.test.ts` (6, file mới): `timeHHMMInTimezone`,
    `minutesBetweenHHMM`, và thuật toán "đoán rồi sửa" quy đổi giờ địa
    phương theo IANA timezone sang UTC — xác nhận đúng cả khi có DST
    (`America/New_York` tháng 1 vs tháng 7).
  - `tests/localDataClient.test.ts` (+4, tổng 6): dedupe thông báo, đánh dấu
    đã đọc, lưu/xóa push subscription (thay thế chứ không trùng theo
    endpoint), lưu/đọc `WakeUpLog` theo ngày (upsert).
  - `tests/notifyScheduledFunction.test.ts` (7, file mới): hành vi thật của
    Netlify Scheduled Function (mock `@supabase/supabase-js` + `web-push`,
    không cần key/project thật) — xem chi tiết ở mục thông báo phía trên.
- `npm run typecheck` sạch, `npm run lint` sạch (0 lỗi, 0 cảnh báo),
  `npm run build` thành công — đã chạy lại nhiều lần trong quá trình code
  Phase 3, không chỉ ở cuối (xem `CLAUDE_HANDOFF.md` phần log lệnh).
- React Testing Library đã cài đặt nhưng **chưa có test component nào**
  (không đổi từ Phase 1/2).
- Playwright: môi trường build (sandbox) vẫn không có trình duyệt được cài
  sẵn cho Playwright, nên **E2E test chưa chạy được** — hạn chế môi trường,
  không phải quyết định bỏ qua.

## Đã hoàn thành (Phase 2 — AI assistant, Groq)

### Backend thật (feature_8, ai_action_security)
- `netlify/functions/ai-assistant.ts`: thay thế stub 501 bằng tích hợp Groq
  thật (OpenAI-compatible `/v1/chat/completions`, `response_format:
  json_object`). Model mặc định `openai/gpt-oss-120b` / fallback
  `openai/gpt-oss-20b` — đã tra cứu và xác nhận còn hoạt động tại
  https://console.groq.com/docs/models ngày 19/12/2026 (ghi rõ ngày vì Groq
  đổi lineup thường xuyên); có thể ghi đè qua `GROQ_MODEL`/`GROQ_FALLBACK_MODEL`.
- Tự động fallback sang model dự phòng khi model chính trả 429/5xx (đã test
  xác nhận gọi đúng 2 lần với đúng tên model mỗi lần).
- Xác thực JWT Supabase (`Authorization: Bearer`) khi
  `SUPABASE_URL`+`SUPABASE_SERVICE_ROLE_KEY` được cấu hình — chặn người lạ
  dùng ké quota Groq. Khi không cấu hình (demo-only deploy), bỏ qua và ghi
  rõ giới hạn này trong `netlify/functions/README.md`, không giả vờ có xác
  thực.
- **`ALLOWED_AI_ACTIONS` được thi hành thật**: `src/lib/ai/actions.ts` là
  nguồn allowlist + schema DUY NHẤT, dùng chung bởi backend lẫn frontend
  (tránh lặp logic như rủi ro đã ghi ở recurrence engine). Mọi JSON Groq trả
  về được validate qua `validateAiActionList` — action sai `type`/thiếu
  trường bắt buộc bị loại vào `rejectedActions`, không bao giờ lọt ra ngoài
  dưới dạng hợp lệ. Frontend **re-validate lại lần nữa** trước khi cho phép
  thực thi (phòng thủ nhiều lớp).
- Backend **không bao giờ ghi dữ liệu** — mọi action chỉ là đề xuất; thực
  thi xảy ra ở frontend qua đúng các hàm `DataClient` đã kiểm thử ở Phase 1,
  chỉ sau khi người dùng bấm "Áp dụng" riêng cho từng action. Mỗi action áp
  dụng được ghi vào bảng `activity_logs` (có sẵn từ Phase 1, chưa ai dùng)
  làm audit trail — đã thêm `logActivity`/`listActivity` vào `DataClient`.
- Lỗi được xử lý rõ ràng, không đoán mò: thiếu key → 501; Groq 401 → 500 kèm
  gợi ý; Groq không phản hồi/lỗi mạng → 502; Groq trả nội dung không phải
  JSON (dù đã bật `json_object` mode) → 502, không cố "sửa" hộ.

### UI Chat trợ lý (`src/features/assistant/`, route `/assistant`)
- `useAssistant` (hook chính): xây context snapshot, gọi backend, thực thi
  action đã duyệt qua đúng `useTaskBoard`/`useGoals` (không có đường ghi dữ
  liệu riêng cho AI).
- `useAiReport` (hook nhẹ, dùng một lần cho nút "Tạo báo cáo AI" ở trang
  Phân tích — không cần bước duyệt vì không ghi dữ liệu).
- `ChatBubble`, `ActionCard`: hiển thị hội thoại + từng action kèm nút "Áp
  dụng" và trạng thái (đã áp dụng / lỗi).
- 4 gợi ý nhanh (lập lịch hôm nay/tuần, phân tích xu hướng, "tôi đang mất
  động lực") + chọn mục tiêu để chia nhỏ ngay trên trang.
- Tích hợp vào các trang khác, **có kiểm soát, không đổi hành vi mặc
  định**: nút 🤖 trên `GoalCard` (chỉ hiện khi được truyền prop, mặc định
  không có) điều hướng sang trợ lý với câu hỏi "chia mục tiêu" đã điền sẵn;
  banner mất động lực trên trang "Hôm nay" (ẩn mặc định, chỉ hiện khi
  `detectMotivationDip` phát hiện dấu hiệu).

### Context đưa cho AI — kiến trúc có chủ đích
`src/lib/ai/context.ts` (`buildAiContextSnapshot`) xây một bản tóm tắt dữ
liệu đã giới hạn kích thước (tối đa 40 công việc, cửa sổ occurrence -7/+14
ngày, tối đa 20 mục tiêu active-trước/10 cột mốc mỗi mục tiêu, các trường hồ
sơ động lực cắt ở 400 ký tự) ngay ở **frontend**, gửi kèm trong request —
không phải backend tự truy vấn. Đây là lựa chọn kiến trúc có chủ đích (ghi
rõ lý do trong code + `netlify/functions/README.md`): cách duy nhất hoạt
động giống nhau ở cả chế độ demo cục bộ (không backend) lẫn Supabase thật,
và tránh một bản sao logic truy vấn thứ hai ở phía server.
Lưu ý Phase 3: `netlify/functions/notify-scheduled.ts` là **ngoại lệ có chủ
đích duy nhất** với nguyên tắc này — nó buộc phải tự truy vấn Supabase vì
không có client nào đang mở app lúc nó chạy (xem mục thông báo ở trên và
`netlify/functions/README.md`).

### Phát hiện và sửa một lỗ hổng thật của Phase 1
Trong lúc rà soát để viết Phase 2, phát hiện `netlify/functions/` **không**
nằm trong phạm vi bất kỳ `tsconfig` nào — `npm run typecheck` ở Phase 1 thực
ra không kiểm tra function nào cả (dù `npm run typecheck` vẫn báo "sạch",
vì nó chỉ không nhìn thấy các file đó). Đã thêm `tsconfig.functions.json` +
đưa `netlify/functions` vào include của `tsconfig.app.json` để cả hai
function (AI assistant và stub thông báo) đều được kiểm tra kiểu thật.

### Testing (Phase 2 — cộng dồn với Phase 1, không đổi từ bản giao trước)
60 test mới ở Phase 2 (14+6+10+7+5+3+15, xem bản giao Phase 2 để biết chi
tiết từng file) — tổng Phase 1+2 là 82 test, nay cộng thêm 47 test Phase 3
thành 129 (xem mục Testing ở trên).

## Đã hoàn thành (Phase 3 — xem các mục chi tiết ở trên)

Gộp vào đúng feature tương ứng ở "Đã hoàn thành (Phase 1)" để tránh tách rời
khỏi ngữ cảnh: xem **Chế độ thức dậy nâng cao (feature 6)**, **Hệ thống
thông báo (feature 9)**, và mục **Testing** ở trên. Tóm tắt thay đổi hạ
tầng đi kèm hai feature này:
- `vite.config.ts`: `VitePWA` chuyển chiến lược `generateSW` → `injectManifest`.
- `tsconfig.sw.json` (mới): project TypeScript riêng cho `src/sw.ts` (cần
  lib `WebWorker`, xung đột với lib `DOM` dùng ở project chính) —
  `tsconfig.app.json` đã thêm `exclude: ["src/sw.ts"]` tương ứng.
- `tsconfig.functions.json`: mở rộng `include` để bao được
  `src/lib/notificationEngine.ts` + `src/lib/dataClient/supabase.ts` (và
  các phụ thuộc bắc cầu) mà `notify-scheduled.ts` cần — kèm `exclude:
  ["src/lib/dataClient/index.ts"]` vì file đó dùng `import.meta.env` (chỉ
  có kiểu khi chạy trong project Vite, không có trong project functions).
- `package.json`: thêm dependency `web-push`; devDependencies
  `@types/web-push`, `workbox-core`, `workbox-precaching`, `workbox-routing`.
- `netlify.toml`: thêm `[functions."notify-scheduled"]` với
  `schedule = "*/15 * * * *"`.
- `.env.example`: thêm `VITE_VAPID_PUBLIC_KEY` (biến frontend, an toàn để
  lộ) bên cạnh `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT` đã có
  sẵn placeholder từ trước.

## Đã hoàn thành (Phase 4 — trải nghiệm nâng cao)

- **Ảnh nền tùy chỉnh** (`src/features/settings/CustomBackgroundCard.tsx` +
  `src/components/layout/CustomBackgroundLayer.tsx`): tải ảnh lên (nén tự
  động trước khi tải — xem mục nén ảnh bên dưới), xem trước, chỉnh vị trí
  ngang/dọc, phóng to, độ mờ (blur), lớp phủ tối, gỡ ảnh. Dùng lại đúng
  `CustomBackgroundSettings` đã có từ Phase 1 — không đổi schema. Bucket
  Storage mới `custom-backgrounds` (private, policy riêng theo user) —
  `DataClient.uploadCustomBackground` / `getCustomBackgroundUrl` /
  `deleteCustomBackground` ở cả `local.ts` (blob cache trong tab) và
  `supabase.ts` (signed URL 10 phút).
- **Lưu snapshot báo cáo phân tích** (`src/features/analytics/useAnalyticsReports.ts`):
  nút "Lưu báo cáo" trên trang Phân tích ghi `AnalyticsMetrics` hiện tại +
  tóm tắt AI (nếu đã tạo) vào bảng `analytics_reports` (schema có sẵn từ
  Phase 1, giờ mới có UI ghi/đọc). Lịch sử hiển thị dạng danh sách, kèm so
  sánh tỷ lệ hoàn thành với lần lưu liền trước (mũi tên tăng/giảm).
  `DataClient.saveAnalyticsReport` / `listAnalyticsReports` ở cả 2
  implementation.
- **Nén ảnh phía client** (`src/lib/imageCompression.ts`): resize về tối đa
  1600px cạnh dài + re-encode JPEG chất lượng 0.8 qua Canvas API, trước khi
  gọi `uploadEvidence`/`addMotivationImage`/`uploadCustomBackground`. Luôn
  resolve (không bao giờ throw) — nếu môi trường không hỗ trợ Canvas, ảnh
  quá nhỏ, hoặc sai định dạng, trả về file gốc không đổi. Có timeout nội bộ
  8 giây để không bao giờ treo vô hạn khi decode ảnh thất bại âm thầm (phát
  hiện qua chính môi trường test jsdom ở đây — xem
  `tests/imageCompression.test.ts`).
- **Badge đồng bộ chi tiết** (`src/lib/syncStatus.ts`,
  `src/features/sync/SyncStatusBadge.tsx`): bọc `SupabaseDataClient` bằng
  `Proxy` để tự động báo 4 trạng thái — đang đồng bộ / đã lưu / đang chờ kết
  nối (khi `navigator.onLine === false`) / thất bại kèm thông báo lỗi. Chỉ
  áp dụng cho chế độ Supabase — chế độ demo cục bộ đã có banner "chưa lưu
  server" rõ ràng từ trước, không cần thêm badge.
- **Xuất/xóa dữ liệu cá nhân** (`src/features/settings/DataPrivacyCard.tsx`):
  xuất toàn bộ dữ liệu (mọi bảng user sở hữu) thành file JSON tải về trực
  tiếp từ trình duyệt; xóa toàn bộ dữ liệu có xác nhận gõ lại chữ "XÓA".
  `DataClient.exportUserData` / `deleteAllUserData` ở cả 2 implementation —
  xem "Quyết định thiết kế đáng chú ý" bên dưới về phạm vi chính xác của xóa
  dữ liệu (không xóa tài khoản Supabase Auth, có giữ lại `activity_logs` làm
  nhật ký).
- **(Nợ kỹ thuật, không bắt buộc nhưng đã làm) Rate limiting cho
  `ai-assistant.ts`**: sliding-window 20 request/phút/khóa (khóa theo
  `user_id` nếu đã xác thực Supabase, theo IP nếu không), best-effort (state
  trong bộ nhớ, chỉ hiệu quả trong 1 instance Lambda đang "ấm") — xem "Nợ kỹ
  thuật" về giới hạn của cách tiếp cận này.
- **(Nợ kỹ thuật, không bắt buộc nhưng đã làm) Con trỏ phân trang cho
  `notify-scheduled.ts`**: bảng `scheduler_state` mới lưu watermark
  `user_id` cuối cùng đã xử lý; mỗi lần chạy `order(user_id).gt(cursor)`,
  hết bảng thì quay lại từ đầu — đảm bảo mọi user đều được xử lý qua đủ số
  lần chạy thay vì luôn ưu tiên cùng nhóm đầu danh sách.

### Quyết định thiết kế đáng chú ý (Phase 4)

- **`deleteAllUserData` không xóa tài khoản Supabase Auth.** Chỉ xóa toàn bộ
  dữ liệu (mọi bảng + file Storage) và đặt lại preferences/motivation profile
  về mặc định. Lý do: xóa tài khoản Auth thật cần gọi
  `auth.admin.deleteUser` bằng service role — một Netlify Function mới,
  ngoài phạm vi "xóa dữ liệu cá nhân" tối thiểu mà đặc tả yêu cầu, và rủi ro
  hơn (không thể hoàn tác, cần test kỹ với project thật mà môi trường này
  không có). UI đã nói rõ điều này với người dùng trước khi họ xác nhận xóa.
- **`activity_logs` được giữ lại khi xóa dữ liệu**, với một bản ghi mới
  `action: 'user_data_deleted'` ghi trước khi xóa — tiếp tục đúng vai trò
  "nhật ký bất biến" mà bảng này đã có từ Phase 1 (insert-only, không có
  policy update/delete), thay vì trở thành ngoại lệ bị xóa sạch.
- **Rate limiting là best-effort, không phải đảm bảo** — state sống trong bộ
  nhớ một Lambda instance, không chia sẻ giữa các instance chạy song song.
  Đủ để chặn một client/script lỗi gọi lặp vào cùng một instance đang ấm,
  không chặn được tấn công phân tán thật. Ghi rõ trong comment code; nếu cần
  đảm bảo thật, cần state dùng chung (bảng Supabase đếm lượt gọi, hoặc
  Upstash/Redis).

## Chưa kiểm thử (quan trọng — đọc trước khi tin tưởng)

- **Toàn bộ `SupabaseDataClient`** (`src/lib/dataClient/supabase.ts`) và các
  file SQL (`supabase/migrations/0001_init.sql`,
  `supabase/policies/rls.sql`, `supabase/policies/storage.sql`): viết cẩn
  thận theo tài liệu Supabase hiện hành, nhưng môi trường tạo ra dự án này
  **không có project Supabase thật** để kết nối và chạy thử. Trước khi dùng
  cho dữ liệu thật: tạo một project thử nghiệm, chạy migrations, tạo tài
  khoản, thử đủ luồng (tạo task, hoàn thành kèm ảnh, tạo mục tiêu, tổng kết
  cuối ngày, xác nhận thức dậy, đăng ký Web Push) và xác nhận dữ liệu xuất
  hiện đúng trong Table Editor.
- RPC `ensure_task_occurrences` mới viết bằng SQL thuần, logic cố gắng mô
  phỏng `src/lib/recurrence.ts` nhưng **hai bản này độc lập** — nếu một bên
  được sửa mà bên kia không, chúng sẽ lệch nhau. Xem "Nợ kỹ thuật".
- Playwright E2E: chưa chạy được trong môi trường này (xem Testing ở trên).
- **`netlify/functions/ai-assistant.ts` (Phase 2):** đã có 15 test thật với
  Groq/Supabase được mock — xác nhận logic (parse, validate, fallback
  model, xử lý lỗi, cổng xác thực) đúng như thiết kế. **Chưa** test
  round-trip với một `GROQ_API_KEY` thật + mạng Internet thật, vì môi
  trường tạo ra bản giao này không có key thật. Xem
  `netlify/functions/README.md`.
- **`netlify/functions/notify-scheduled.ts` (Phase 3):** đã có 7 test tích
  hợp với `@supabase/supabase-js`/`web-push` được mock — xác nhận logic
  (upsert chống trùng, gửi push, dọn subscription hết hạn, cô lập lỗi theo
  user). **Chưa** test gửi Web Push thật tới một trình duyệt thật đang
  chạy, vì không có cặp khóa VAPID + hạ tầng deploy thật trong môi trường
  này. Netlify Scheduled Functions cũng **chỉ chạy trên site đã deploy
  thật** — không chạy được khi chỉ `npm run dev`/`netlify dev` cục bộ, nên
  bản thân việc "có thực sự được gọi mỗi 15 phút" cũng chưa thể tự xác nhận
  ở đây. Xem `netlify/functions/README.md` mục "Đã kiểm thử gì".
- **Web Push đầu-cuối thật** (đăng ký trình duyệt → lưu subscription →
  function gửi → trình duyệt/hệ điều hành hiện thông báo khi app đã đóng):
  chưa thử được vì cần đồng thời cả 3 điều kiện ở trên (Supabase thật, VAPID
  key thật, site đã deploy) — không có trong môi trường tạo bản giao này.
  Tự thử theo đúng các bước trong
  `src/features/notifications/README.md` sau khi deploy.
- **(Phase 4) Bucket `custom-backgrounds` và các method Supabase mới**
  (`uploadCustomBackground`, `getCustomBackgroundUrl`,
  `deleteCustomBackground`, `saveAnalyticsReport`, `listAnalyticsReports`,
  `exportUserData`, `deleteAllUserData`): viết theo đúng pattern của các
  method tương tự đã có từ Phase 1 (evidence/motivation upload), có test
  thật cho nhánh `LocalDataClient` (`tests/localDataClient.test.ts`), nhưng
  **chưa chạy thử với project Supabase thật** — cùng lý do như toàn bộ
  `SupabaseDataClient` ở trên. Đặc biệt `deleteAllUserData` nên được thử kỹ
  trên project thử nghiệm (không phải dữ liệu thật) trước khi tin tưởng,
  vì đây là thao tác không thể hoàn tác.
- **(Phase 4) Bảng `scheduler_state` và con trỏ phân trang của
  `notify-scheduled.ts`**: logic đọc/ghi cursor có test thật (mock) xác nhận
  đúng hành vi `.gt()`/`.order()` và việc lưu/đặt lại cursor, nhưng **chưa
  thử với số lượng user thật đủ lớn để vượt quá một batch** — hành vi
  "nhiều lần chạy liên tiếp rồi quay vòng đủ hết mọi user" mới chỉ được xác
  nhận ở mức logic, chưa quan sát trên dữ liệu thật qua nhiều lần chạy theo
  lịch thật.
- **(Phase 4) Rate limiting của `ai-assistant.ts`** chỉ test được ở mức logic
  (mock, 1 instance) — bản chất best-effort của nó (không chia sẻ state giữa
  nhiều Lambda instance) chỉ có thể quan sát thật trên một site đã deploy
  với traffic thật, không có trong môi trường này.

## Nợ kỹ thuật cần biết

1. **Recurrence logic tồn tại ở 2 nơi** (TypeScript cho client-side generation
   khi người dùng mở app, SQL cho RPC phía server). Rủi ro: sửa một bên quên
   sửa bên kia → hai nguồn occurrence không khớp. Phase 2 và Phase 3 đều
   không đụng tới mục này (không liên quan AI/thông báo) — vẫn khuyến nghị:
   chuyển RPC sang gọi lại cùng logic TypeScript qua Netlify Function thay
   vì duplicate trong SQL (đã ghi chú ngay trong file migration).
2. Ảnh (evidence, vision board) ở chế độ demo chỉ tồn tại trong bộ nhớ tab
   hiện tại (object URL) — mất khi tải lại trang. Đã giải thích rõ trong
   code (`localStore.ts`) và cho người dùng (banner demo mode), không phải
   bug ẩn.
3. `SupabaseDataClient.ensureAndListOccurrences` gọi RPC rồi query lại toàn
   bảng trong khoảng ngày — có thể tối ưu bằng cách RPC trả thẳng dữ liệu,
   để dành khi có dữ liệu thật để đo hiệu năng.
4. ~~**(Phase 2)** Rate limiting thật cho `ai-assistant.ts` chưa triển khai.~~
   **Đã làm ở Phase 4** (sliding-window 20 req/phút/khóa theo user hoặc IP) —
   nhưng vẫn chỉ best-effort trong 1 instance Lambda, không phải giới hạn
   được chia sẻ giữa nhiều instance chạy song song. Nếu lưu lượng thật tăng
   đáng kể, cân nhắc chuyển sang state dùng chung (bảng Supabase đếm lượt
   gọi, hoặc Upstash/Redis) để có giới hạn chính xác tuyệt đối.
5. **(Phase 2)** `useAiReport` và `useAssistant` đều tự gọi `useTaskBoard`/
   `useGoals`/`useMotivation` riêng — khi cả hai cùng mount trên một trang
   (hiện không xảy ra, mỗi hook chỉ dùng ở một trang), dữ liệu sẽ được tải
   2 lần độc lập thay vì chia sẻ. Không phải bug, nhưng nên lưu ý nếu gộp
   UI sau này. **(Phase 3)** `useNotifications.ts` có cùng kiểu đánh đổi
   này — nó tự gọi `useTaskBoard(14, 1)` và `useGoals()` để tính thông báo
   đến hạn, độc lập với mọi hook khác đang mount cùng lúc.
6. ~~**(Phase 3)** `notify-scheduled.ts` không có con trỏ phân trang.~~ **Đã
   làm ở Phase 4**: bảng `scheduler_state` lưu watermark `user_id`, mỗi lần
   chạy tiếp tục từ đó và quay vòng khi hết bảng. Vẫn còn giới hạn: một lần
   chạy chỉ xử lý tối đa `DEFAULT_USER_BATCH_LIMIT` (200, chỉnh qua
   `NOTIFY_USER_BATCH_LIMIT`) user, nên số user càng vượt xa con số đó thì độ
   trễ tệ nhất trước khi một user cụ thể được xử lý càng dài — ở quy mô lớn
   hơn nhiều, nên cân nhắc sharding (ví dụ theo múi giờ) thay vì chỉ tăng
   giới hạn.
7. **(Phase 3)** Lịch chạy mỗi 15 phút của `notify-scheduled.ts` nghĩa là một
   thông báo "đến hạn" có thể hiện muộn tới ~15 phút theo thiết kế — không
   phải bug, nhưng cần biết nếu có tính năng sau này cần độ chính xác cao
   hơn (ví dụ nhắc đúng phút cho một cuộc hẹn).
8. **(Phase 4)** `deleteAllUserData` xóa toàn bộ dữ liệu nhưng **không xóa
   tài khoản Supabase Auth** — xem "Quyết định thiết kế đáng chú ý" ở mục
   Phase 4 phía trên. Nếu sau này cần xóa tài khoản thật ("quyền được quên"
   đầy đủ), sẽ cần thêm một Netlify Function mới dùng service role gọi
   `auth.admin.deleteUser`.

## Tệp đã tạo/sửa

### Bản giao Phase 1 (lần đầu)
Toàn bộ cây thư mục `life-manager/` — xem `README.md` phần "Cấu trúc dự án".
Đây là lần giao đầu tiên nên không có "tệp đã sửa" khác, tất cả đều là tệp
mới.

### Bản giao Phase 2 — xem lịch sử trong `CLAUDE_HANDOFF.md` (Phiên 2).

### Bản giao Phase 3 (lần này — thông báo + thức dậy nâng cao)

**Tệp mới:**
- `src/lib/notificationEngine.ts` — logic thuần "thông báo nào đến hạn",
  dùng chung client/server.
- `src/lib/wakeupChallenge.ts` — sinh + kiểm tra thử thách thức dậy thuần,
  tất định.
- `src/lib/pushPayload.ts` — parse payload push + chọn route cho service
  worker, dùng chung bởi `src/sw.ts` và test.
- `src/sw.ts` — service worker thật (thay cho `public/sw.js` đã xóa).
- `src/features/notifications/useNotifications.ts`,
  `usePushSubscription.ts`, `NotificationBell.tsx`.
- `src/features/wakeup/useWakeUp.ts`, `WakeUpModal.tsx`, `WakeUpGate.tsx`.
- `tsconfig.sw.json` — project TypeScript riêng cho service worker.
- 6 file test mới: `tests/notificationEngine.test.ts`,
  `wakeupChallenge.test.ts`, `pushPayload.test.ts`, `dates.test.ts`,
  `notifyScheduledFunction.test.ts` (và mở rộng `localDataClient.test.ts`).

**Tệp đã sửa (additive — không đổi hành vi cũ nếu không dùng tính năng mới):**
- `netlify/functions/notify-scheduled.ts` — thay toàn bộ nội dung stub 501
  bằng Netlify Scheduled Function thật.
- `netlify.toml` — đăng ký lịch chạy cho `notify-scheduled`.
- `src/types/index.ts` — thêm `PushSubscriptionKeys`, `PushSubscriptionInput`
  (các type khác — `AppNotification`, `NotificationCategory`,
  `NotificationPreferences`, `WakeUpSettings`, `WakeUpLog` — đã có sẵn từ
  Phase 1/2, chỉ dùng thật lần đầu ở Phase 3).
- `src/lib/dates.ts` — thêm `timeHHMMInTimezone`, `minutesBetweenHHMM`,
  `combineDateTimeInTimezone`.
- `src/lib/dataClient/types.ts`, `local.ts`, `supabase.ts` — thêm 9 method
  mới (`listNotifications`, `createNotificationIfAbsent`,
  `markNotificationRead`, `markAllNotificationsRead`,
  `savePushSubscription`, `removePushSubscription`,
  `getWakeUpLogForDate`, `saveWakeUpLog`, `listWakeUpLogs`) vào interface +
  cả 2 implementation; xuất thêm (export) 6 hàm map row→domain đã có sẵn
  trong `supabase.ts` (trước đó là private) để `notify-scheduled.ts` dùng
  lại được mà không sao chép logic.
- `src/components/layout/AppLayout.tsx` — mount `<WakeUpGate />` và
  `<NotificationBell />` toàn cục.
- `src/pages/SettingsPage.tsx` — mở rộng phần wake-up + thông báo từ
  placeholder thành UI thật.
- `src/pages/AnalyticsPage.tsx` — thêm tỷ lệ xác nhận thức dậy thật.
- `vite.config.ts` — chiến lược PWA `generateSW` → `injectManifest`.
- `tsconfig.app.json` — thêm `exclude: ["src/sw.ts"]`.
- `tsconfig.json` — thêm tham chiếu tới `tsconfig.sw.json`.
- `tsconfig.functions.json` — mở rộng `include`, thêm `exclude` cho
  `dataClient/index.ts` (xem "Đã hoàn thành (Phase 3)" ở trên).
- `src/vite-env.d.ts` — thêm `VITE_VAPID_PUBLIC_KEY`.
- `package.json` — thêm `web-push` + 3 devDependency liên quan workbox.
- `.env.example` — thêm `VITE_VAPID_PUBLIC_KEY`.
- `src/features/notifications/README.md`, `netlify/functions/README.md` —
  viết lại, phản ánh trạng thái thật Phase 3.
- `PROJECT_STATUS.md`, `REQUIREMENTS_CHECKLIST.md`, `CLAUDE_HANDOFF.md` —
  cập nhật trạng thái (file này + 2 file kia).
- **Đã xóa:** `public/sw.js` (stub tài liệu Phase 1/2, không còn cần).

### Bản giao Phase 4 (lần này — trải nghiệm nâng cao)

**Tệp mới:**
- `src/lib/imageCompression.ts` — nén ảnh phía client (thuần, không phụ
  thuộc React).
- `src/lib/syncStatus.ts` — state machine đồng bộ thuần + hàm bọc
  `DataClient` bằng `Proxy`.
- `src/features/sync/useSyncStatus.ts`, `SyncStatusBadge.tsx`.
- `src/features/settings/CustomBackgroundCard.tsx`, `DataPrivacyCard.tsx`.
- `src/features/analytics/useAnalyticsReports.ts`.
- `src/components/layout/CustomBackgroundLayer.tsx`.
- 3 file test mới: `tests/imageCompression.test.ts`, `syncStatus.test.ts`,
  và mở rộng `localDataClient.test.ts` + `aiAssistantFunction.test.ts` +
  `notifyScheduledFunction.test.ts`.

**Tệp đã sửa (additive — không đổi hành vi cũ nếu không dùng tính năng mới):**
- `src/types/index.ts` — thêm `ExportedUserData`.
- `src/lib/dataClient/types.ts`, `local.ts`, `supabase.ts` — thêm 7 method
  mới (`uploadCustomBackground`, `getCustomBackgroundUrl`,
  `deleteCustomBackground`, `saveAnalyticsReport`, `listAnalyticsReports`,
  `exportUserData`, `deleteAllUserData`) vào interface + cả 2
  implementation.
- `src/lib/dataClient/localStore.ts` — thêm `revokeCachedBlobUrl`,
  `revokeAllCachedBlobUrls`.
- `src/lib/dataClient/index.ts` — bọc client Supabase bằng
  `wrapDataClientWithSyncStatus`.
- `src/components/layout/AppLayout.tsx` — mount `<CustomBackgroundLayer />`
  (khi theme = custom) và `<SyncStatusBadge />`.
- `src/pages/SettingsPage.tsx` — thêm `<CustomBackgroundCard />` và
  `<DataPrivacyCard />`.
- `src/pages/AnalyticsPage.tsx` — thêm nút lưu báo cáo + lịch sử báo cáo.
- `src/features/tasks/CompletionModal.tsx`,
  `src/features/motivation/useMotivation.ts` — nén ảnh trước khi upload.
- `tests/setup.ts` — thêm polyfill `URL.createObjectURL`/`revokeObjectURL`
  cho jsdom (thiếu sẵn trong môi trường test, chặn mọi test đụng tới
  đường upload ảnh — không chỉ của Phase 4).
- `netlify/functions/ai-assistant.ts` — thêm rate limiting (xem "Nợ kỹ
  thuật" #4); `verifySupabaseAuthIfConfigured` giờ trả thêm `userId`.
- `netlify/functions/notify-scheduled.ts` — thêm con trỏ phân trang (xem
  "Nợ kỹ thuật" #6); `USER_BATCH_LIMIT` đổi thành
  `DEFAULT_USER_BATCH_LIMIT` + biến môi trường `NOTIFY_USER_BATCH_LIMIT`.
- `supabase/migrations/0001_init.sql` — thêm bảng `scheduler_state`.
- `supabase/policies/rls.sql` — thêm policy delete còn thiếu cho
  `wake_up_logs`/`analytics_reports`/`notifications` (cần cho
  `deleteAllUserData`), bật RLS không policy cho `scheduler_state`.
- `supabase/policies/storage.sql` — thêm bucket + policy
  `custom-backgrounds`.
- `.env.example`, `DEPLOYMENT.md`, `README.md` — cập nhật theo các thay đổi
  trên.

## Phase tiếp theo chính xác

**Không còn phase nào được yêu cầu sẵn.** Toàn bộ 5 mục Phase 4 trong đặc tả
gốc cộng cả 2 mục nợ kỹ thuật tùy chọn (rate limiting, phân trang cursor) đã
xong. Nếu tiếp tục, ưu tiên hợp lý nhất theo đúng tinh thần trung thực của dự
án này là mục "Chưa kiểm thử": thuê/tạo một project Supabase thật, chạy đủ 3
file SQL theo đúng thứ tự, deploy lên Netlify thật với `GROQ_API_KEY` +
VAPID key thật, rồi tự tay đi qua từng luồng (đặc biệt `deleteAllUserData` —
thao tác không thể hoàn tác, nên thử trên project thử nghiệm trước). Ngoài
ra còn 2 nợ kỹ thuật chưa giải quyết đáng cân nhắc nếu có thời gian: hợp nhất
2 bản recurrence logic (TypeScript + SQL, mục "Nợ kỹ thuật" #1), và nếu có
nhu cầu "xóa tài khoản" đầy đủ (không chỉ xóa dữ liệu) thì cần thêm Netlify
Function dùng service role gọi `auth.admin.deleteUser` (mục #8).
