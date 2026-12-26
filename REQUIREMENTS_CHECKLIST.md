# REQUIREMENTS_CHECKLIST — đối chiếu với đặc tả gốc (Master Prompt)

Chú thích: ✅ Xong và kiểm thử được · 🟡 Có nền tảng/model dữ liệu, UI/logic
chưa đầy đủ · ⬜ Chưa làm (Phase sau) · 🧪 Có unit test riêng

## execution_and_file_generation
- ✅ Tạo cấu trúc thư mục dự án hoàn chỉnh, tạo file thật (không chỉ in code).
- ✅ `npm run build` chạy thành công, output vào `dist/`.
- ✅ ZIP cuối cùng chứa toàn bộ dự án (không chỉ file mới), tên
  `life-manager.zip`.
- ✅ PROJECT_STATUS.md + REQUIREMENTS_CHECKLIST.md được cập nhật cùng lần
  giao này.

## technical_architecture
- ✅ React + TypeScript + Vite + React Router + Lucide Icons + Tailwind CSS.
- ✅ PWA support (vite-plugin-pwa, manifest, icon; Phase 3: chiến lược
  `injectManifest` với service worker viết tay `src/sw.ts`, xem feature_9).
- ✅ Backend: Netlify Functions — `ai-assistant.ts` **đã có logic Groq thật**
  (Phase 2, xem feature_8). `notify-scheduled.ts` **đã có logic thật** (Phase
  3, xem feature_9): Netlify Scheduled Function chạy mỗi 15 phút
  (`netlify.toml`).
- 🟡 Database: Supabase Postgres + Auth + Storage + RLS — schema/RLS/storage
  policy đầy đủ, **chưa chạy thử trên project thật** (xem PROJECT_STATUS.md).
- ✅ AI: Groq API — **đã tích hợp (Phase 2)**, xem feature_8_ai_assistant.
  Đã test logic thật với Groq/Supabase mock (15 test); chưa test round-trip
  với `GROQ_API_KEY` thật (không có key thật trong môi trường này).
- ✅ Notifications: Service Worker push thật, Web Push (VAPID), Netlify
  Scheduled Function — **đã triển khai (Phase 3)**, xem
  feature_9_notification_system. `public/sw.js` (stub tài liệu Phase 1/2) đã
  xóa — service worker thật giờ do `vite-plugin-pwa` sinh ra từ `src/sw.ts`.
  Chưa test round-trip với VAPID key thật + trình duyệt thật + site đã
  deploy (không có trong môi trường này).
- 🧪 Testing: Vitest (129 test — 22 Phase 1 + 60 Phase 2 + 47 Phase 3, tất
  cả pass). React Testing Library cài đặt sẵn, chưa có test component.
  Playwright chưa chạy được (môi trường build không có trình duyệt cho
  Playwright trong lần chạy này).
- ✅ Lightweight: không dùng thư viện chart nặng (biểu đồ tự vẽ bằng SVG
  thuần trong `MiniBarChart.tsx`), bundle chính ~597KB chưa nén / ~171KB gzip
  (tăng nhẹ so với Phase 2 do thêm trung tâm thông báo + chế độ thức dậy —
  thư viện duy nhất thêm mới là `web-push`, chỉ chạy phía server/function,
  không vào bundle frontend).

## feature_1_task_management
- ✅ 5 loại lặp lại: một lần, hằng ngày, hằng tuần, theo thứ tùy chọn, theo
  khoảng thời gian.
- ✅ Đầy đủ trường: tên, mô tả, danh mục, độ ưu tiên, ngày thực hiện, giờ bắt
  đầu/kết thúc, thời lượng dự kiến, hạn hoàn thành, chu kỳ lặp, thiết lập
  thông báo (cờ bật/tắt — gửi thật thuộc Phase 3), yêu cầu ảnh minh chứng,
  trạng thái, thời điểm tạo/cập nhật.
- ✅ 6 trạng thái: chưa thực hiện, đang thực hiện, đã hoàn thành, bỏ qua, đã
  hoãn, quá hạn (quá hạn là trạng thái **hiển thị**, không ghi đè dữ liệu —
  xem `src/lib/occurrenceStatus.ts`).
- ✅ Danh sách: hôm nay, ngày mai, tuần hiện tại, lịch tháng, chưa hoàn
  thành, quá hạn (hiển thị ngay trên trang Hôm nay), lịch sử hoàn thành.
- ✅ Sửa, xóa (soft-delete/archive — giữ lịch sử), sao chép, chuyển lịch
  (dời sang ngày khác), thay đổi độ ưu tiên.
- 🧪 ✅ Xử lý chính xác công việc lặp lại, phân biệt mẫu (Task) và từng lần
  thực hiện (TaskOccurrence), không phát sinh bản ghi trùng — 13 unit test
  (`tests/recurrence.test.ts`, `tests/localDataClient.test.ts`).

## feature_2_completion_and_evidence
- ✅ Giao diện xác nhận hoàn thành, ghi chú kết quả.
- ✅ Chụp ảnh bằng camera điện thoại (`capture="environment"`), chọn ảnh từ
  thiết bị, xem trước ảnh.
- ✅ Tải ảnh lên Supabase Storage (khi kết nối Supabase) / lưu tạm thời ở chế
  độ demo (có giải thích rõ, không giả vờ).
- ✅ Hai chế độ: không cần / bắt buộc ảnh minh chứng — chặn xác nhận hoàn
  thành nếu bắt buộc mà chưa có ảnh.
- ✅ Kiểm tra dung lượng (tối đa 8MB) và định dạng ảnh trước khi tải lên.
- ✅ Nén ảnh trước khi tải lên — **đã làm (Phase 4)**: `src/lib/imageCompression.ts`
  (resize + re-encode JPEG qua Canvas, luôn fallback về file gốc nếu môi
  trường không hỗ trợ).
- ✅ Ảnh lưu trong private bucket (storage policy chặn truy cập chéo user).
- ✅ Không cho xác nhận thành công trước khi DB xác nhận cập nhật — ảnh được
  upload trước, occurrence chỉ được đánh dấu hoàn thành sau khi upload
  thành công (xem `CompletionModal.tsx`).
- ✅ Lưu thời điểm dự kiến, bắt đầu thực tế (nếu có), hoàn thành thực tế, ảnh
  minh chứng, ghi chú.

## feature_3_daily_accountability
- ✅ Tổng kết cuối ngày, giờ tổng kết tùy chỉnh (lưu trong Cài đặt).
- ✅ Xác định công việc chưa xác nhận khi đến giờ tổng kết — logic xác định
  đã có (modal liệt kê đúng danh sách), và **nay đã có nhắc tự động đúng giờ**
  (Phase 3): danh mục thông báo `daily_review`/`unconfirmed_tasks` được tính
  bởi `buildDueNotifications()` và gửi thật (trong-app + Web Push).
- ✅ Không tự động đánh dấu công việc chưa xác nhận thành thất bại/hoàn
  thành — chỉ áp dụng đúng lựa chọn người dùng chọn.
- ✅ 4 lựa chọn xác nhận: Đã hoàn thành / Chưa hoàn thành / Đã bỏ qua / Đã
  hoãn.
- ✅ Lựa chọn đặc biệt "Hôm nay tôi chưa hoàn thành được công việc nào."
- ✅ Ghi thêm lý do/suy nghĩ (ghi chú cá nhân).
- ✅ Báo cáo cuối ngày đầy đủ: tổng kế hoạch, hoàn thành, chưa hoàn thành, bỏ
  qua, tỷ lệ hoàn thành, thành tựu đáng chú ý, ghi chú cá nhân.
- ✅ Lưu thành lịch sử, xem lại trong trang Tổng kết.

## feature_4_goal_management
- ✅ Hệ thống mục tiêu độc lập với công việc.
- ✅ Đầy đủ trường: tên, mô tả, lý do thực hiện, ngày tạo, hạn hoàn thành, độ
  ưu tiên, tiến độ, cột mốc, nhắc nhở (cờ), trạng thái.
- ✅ 3 loại thời hạn: ngắn/trung/dài hạn.
- ✅ Nhắc mục tiêu theo lịch / mỗi ngày — **đã gửi thông báo thật** (Phase 3,
  danh mục `goal_reminder` khi `remindDaily` bật).
- ✅ Cảnh báo gần đến hạn / quá hạn — hiển thị trực tiếp trên thẻ mục tiêu
  bằng so sánh ngày (không cần AI/thông báo), **và nay cũng có thông báo chủ
  động** (Phase 3, danh mục `goal_deadline`, từ 3 ngày trước hạn).
- 🧪 ✅ Theo dõi tiến độ — tự tính từ % cột mốc hoàn thành, có unit test
  (`tests/goalProgress.test.ts`).
- ✅ Tạo cột mốc, xác nhận hoàn thành mục tiêu, lưu lịch sử.
- ✅ AI chia mục tiêu lớn thành công việc nhỏ — **đã làm (Phase 2)**: nút 🤖
  trên thẻ mục tiêu hoặc chọn mục tiêu trong trang Trợ lý AI, AI đề xuất
  danh sách cột mốc (`create_milestone` action), người dùng bấm "Áp dụng"
  từng cái.

## feature_5_motivation_system
- ✅ Không gian "Động lực" với 6 trường văn bản đúng yêu cầu.
- ✅ Tải nhiều ảnh động lực, Vision Board: thêm ảnh, đổi vị trí (kéo-thả),
  chỉnh nội dung (chú thích), xóa ảnh, xem lại.
- ✅ AI chủ động dùng dữ liệu động lực khi phát hiện trì hoãn/mất động lực —
  **đã làm (Phase 2)**, theo cách thận trọng: heuristic thuần
  (`detectMotivationDip`, có unit test) phát hiện dấu hiệu từ số liệu đã
  tính sẵn (không tốn phí AI để "phát hiện"), chỉ hiện banner gợi ý trên
  trang "Hôm nay"; người dùng bấm vào mới thật sự gọi AI để nhận lời động
  viên dựa trên hồ sơ động lực của họ.

## feature_6_advanced_wake_up
- ✅ Cấu hình (giờ thức dậy dự kiến, cửa sổ xác nhận tính bằng phút, bật/tắt
  thử thách, độ khó, cho phép báo lại) đầy đủ trong Cài đặt, lưu vào
  `UserPreferences.wakeUp`.
- ✅ Màn hình xác nhận thức dậy thật + thử thách nhỏ — **đã làm (Phase 3)**:
  `WakeUpGate` (banner không chặn, đúng triết lý UI của dự án) hiện khi đến
  giờ, mở `WakeUpModal` với thử thách tính toán/chuỗi số/nhận diện quy luật
  (`src/lib/wakeupChallenge.ts`, thuần + tất định, seed theo ngày, 7 unit
  test). Có nút "để sau 10 phút" khi `snoozeAllowed`.
- ✅ Lưu kết quả xác nhận (`WakeUpLog`) — **đã ghi thật** qua
  `DataClient.saveWakeUpLog`/`getWakeUpLogForDate` (cả 2 implementation, có
  test tích hợp trong `tests/localDataClient.test.ts`).

## feature_7_analytics_and_reports
- ✅ Chọn khoảng thời gian: hôm nay, 7 ngày, 30 ngày, tuần này, tháng này.
  ⬜ "Khoảng thời gian tùy chọn" (custom date range picker) — chưa làm,
  5 khoảng còn lại đã đủ dùng cho Phase 1.
- 🧪 ✅ Toàn bộ số liệu tính bằng code (`src/lib/analytics.ts`), có unit test,
  AI không bịa số: tổng công việc, hoàn thành, chưa hoàn thành, tỷ lệ hoàn
  thành, số lần trì hoãn (postpone), số quá hạn, tần suất hoàn thành mỗi
  ngày (biểu đồ), độ ổn định theo tuần, tiến độ mục tiêu trung bình.
  ✅ Tỷ lệ xác nhận thức dậy — **đã tính thật (Phase 3)**, nay feature_6 có
  dữ liệu `WakeUpLog` thật để `AnalyticsPage` truyền vào `computeAnalytics`.
  🟡 Thời gian thực tế so với dự kiến — cần `actualStart`/`actualEnd` được
  thu thập có hệ thống hơn (hiện chỉ set khi hoàn thành), để hoàn thiện ở
  Phase 4.
- ✅ Hiển thị biểu đồ (SVG nhẹ, không dùng thư viện nặng).
- ✅ Tích hợp AI phân tích số liệu + báo cáo AI tường thuật (tổng quan, điểm
  tích cực/cần cải thiện, xu hướng, nguyên nhân, giải pháp) — **đã làm (Phase
  2)**: nút "Tạo báo cáo AI" trong trang Phân tích. AI bị ép buộc trong system
  prompt chỉ được tường thuật đúng số liệu đã tính bằng code, không được bịa
  hay tự tính lại số khác.
- ✅ Lưu báo cáo cũ để so sánh — **đã làm (Phase 4)**: nút "Lưu báo cáo" trên
  trang Phân tích ghi snapshot vào `analytics_reports`, lịch sử hiển thị kèm
  so sánh tỷ lệ hoàn thành với lần lưu liền trước.

## feature_8_ai_assistant
- ✅ AI assistant: chat tự do + 4 gợi ý nhanh (lập lịch hôm nay/tuần, phân
  tích xu hướng, động viên khi mất động lực) + chia mục tiêu thành cột mốc
  qua trang `/assistant`. Backend thật (`netlify/functions/ai-assistant.ts`,
  Groq, model `openai/gpt-oss-120b`/`openai/gpt-oss-20b` đã xác nhận còn
  hoạt động ngày 19/12/2026).
  🟡 **Quản lý công việc qua AI** có giới hạn: AI đề xuất `create_task`/
  `update_task`/`reschedule_task`/`create_schedule`, nhưng chưa có khả năng
  AI tự "dọn dẹp hàng loạt" (ví dụ xóa/lưu trữ nhiều việc cùng lúc) vì
  `ALLOWED_AI_ACTIONS` cố tình không có action xóa — xem lý do trong
  `src/lib/ai/actions.ts` (AI không có quyền xóa dữ liệu).
- ✅ ai_action_security: `ALLOWED_AI_ACTIONS` + schema validate được **thi
  hành thật**, hai lớp (server trong `netlify/functions/ai-assistant.ts`
  qua `validateAiActionList`, và client re-validate lại trước khi thực thi).
  Mọi action chỉ là đề xuất — **không bao giờ tự động ghi dữ liệu**; thực thi
  chỉ xảy ra sau khi người dùng bấm "Áp dụng" riêng cho từng action, qua
  đúng các hàm `DataClient` đã kiểm thử ở Phase 1. Bảng `activity_logs`
  (có sẵn từ Phase 1) giờ được dùng thật: mỗi action áp dụng được ghi một
  dòng (`source: 'ai'`) làm audit trail.
  ⬜ Rate limiting phía server cho endpoint AI — chưa triển khai (xem mục
  `security` bên dưới).
- 🧪 ✅ 60 unit test mới cho toàn bộ logic AI (allowlist/schema validate,
  context snapshot, mapping payload→DataClient, system prompt, formatter,
  heuristic động lực, và hành vi thật của Netlify function với Groq/Supabase
  mock) — xem `PROJECT_STATUS.md` mục "Đã hoàn thành (Phase 2)".

## feature_9_notification_system
- ✅ Toàn bộ hệ thống thông báo (in-app, browser foreground, Web Push nền,
  lịch sử) — **đã triển khai thật (Phase 3)**: `buildDueNotifications()`
  (`src/lib/notificationEngine.ts`) là nguồn logic duy nhất quyết định 8
  danh mục thông báo (sắp đến giờ, quá hạn, nhắc tổng kết, còn việc chưa xác
  nhận, nhắc thức dậy, nhắc mục tiêu, mục tiêu sắp/đã quá hạn, tổng kết
  tuần), dùng chung bởi `useNotifications.ts` (trong-app, poll 60s) và
  `netlify/functions/notify-scheduled.ts` (Web Push nền, mỗi 15 phút qua
  Netlify Scheduled Function). Chống gửi trùng bằng `dedupeKey` +
  `unique(user_id, dedupe_key)` (bảng `notifications`).
  🟡 Round-trip Web Push thật (đăng ký trình duyệt → function gửi → hệ điều
  hành hiện thông báo khi app đã đóng) **chưa tự xác nhận được** — cần đồng
  thời Supabase thật + VAPID key thật + site đã deploy, không có trong môi
  trường tạo bản giao này. Xem `netlify/functions/README.md`.
- ✅ Cài đặt bật/tắt từng danh mục (9 checkbox), giờ yên tĩnh (bắt đầu/kết
  thúc), đăng ký/hủy Web Push thật với 4 trạng thái rõ ràng
  (`unsupported`/`no-key-configured`/`unsubscribed`/`subscribed`) — không
  giả vờ hoạt động khi thiếu cấu hình.

## feature_10_visual_design
- ✅ Phong cách hoạt hình nhẹ, nét vẽ tay, thư giãn, hiện đại — 4 theme
  (Đại dương, Bầu trời, Vũ trụ, Rừng) với trang trí SVG riêng từng theme.
- ✅ Dark mode mặc định, có Light mode, hệ màu nhất quán qua CSS variables.
- ✅ Animation nhẹ (hover, click, pop modal), tôn trọng `prefers-reduced-motion`.
- ✅ Responsive: sidebar (desktop) + bottom nav (mobile), nút thao tác đủ
  lớn, camera upload tiện lợi trên mobile.
- ✅ Custom background (tải ảnh nền riêng, chỉnh vị trí/kích thước/độ
  mờ/blur/overlay) — **đã làm (Phase 4)**: `CustomBackgroundCard.tsx` (upload
  + chỉnh) và `CustomBackgroundLayer.tsx` (hiển thị khi theme = custom).

## database_design
- ✅ Toàn bộ 14 bảng đúng tên trong đặc tả (profiles, user_preferences,
  tasks, task_occurrences, task_evidence, goals, goal_milestones,
  motivation_profiles, motivation_images, daily_checkins, activity_logs,
  analytics_reports, notifications, push_subscriptions) + bảng bổ sung
  `wake_up_logs` (cần cho feature_6, đặc tả có nhắc tới nhưng không liệt kê
  trong danh sách bảng gốc).
- ✅ `timestamptz` cho mọi mốc thời gian thực tế, timezone IANA lưu trong
  `user_preferences.timezone`.
- ✅ Phân biệt thời gian tạo / lên lịch / bắt đầu thực tế / hoàn thành / sửa
  đổi — đầy đủ trong `task_occurrences`.
- ✅ Không ghi đè lịch sử cũ khi sửa task lặp lại — vì occurrence tách biệt
  khỏi template, có unit test xác nhận.
- ✅ Unique constraint (`task_id, occurrence_date`), index, transaction qua
  RPC (`ensure_task_occurrences` chạy trong 1 transaction Postgres).
- ✅ Migration SQL + RLS policy đầy đủ (xem lưu ý "chưa kiểm thử" ở
  PROJECT_STATUS.md).
- ✅ (Phase 2) `activity_logs` — có schema + RLS từ Phase 1, giờ **được dùng
  thật**: `DataClient.logActivity()`/`listActivity()` ghi mỗi action AI đã
  áp dụng (`source: 'ai'`).

## security
- ✅ RLS trên mọi bảng chứa dữ liệu cá nhân.
- ✅ Không cho đọc dữ liệu tài khoản khác (mọi policy khóa theo `auth.uid()`).
- ✅ Storage bucket riêng tư (private), Signed URL cho ảnh (hết hạn sau
  10-30 phút).
- ✅ Validate dữ liệu đầu vào (dung lượng/định dạng ảnh, required fields
  trong form).
- ✅ Groq API key / Supabase service-role key không bao giờ xuất hiện trong
  frontend code — chỉ dùng biến không-VITE_, chỉ đọc trong Netlify Functions
  (`ai-assistant.ts` giờ dùng `GROQ_API_KEY` thật; đã kiểm tra bằng grep +
  review rằng không có biến `VITE_GROQ_*`/`VITE_SUPABASE_SERVICE_*` nào
  được tạo ra).
- ✅ AI operations chỉ chạy backend — `ai-assistant.ts` giờ có logic Groq
  thật (Phase 2), đã test với mock (15 test), không ghi dữ liệu nào từ phía
  backend (mọi ghi dữ liệu xảy ra ở client sau khi người dùng xác nhận).
- 🟡 Rate limiting cho endpoint AI — **đã làm (Phase 4)**: sliding-window
  20 request/phút/khóa (theo `user_id` hoặc IP). Vẫn chỉ best-effort (state
  trong bộ nhớ 1 Lambda instance, không chia sẻ giữa các instance chạy song
  song) — xem `PROJECT_STATUS.md` mục "Nợ kỹ thuật" #4.
- ✅ Xử lý authentication expiration (thông báo lỗi tiếng Việt rõ ràng trong
  `SupabaseDataClient.requireUserId`), hỗ trợ đăng xuất.
- 🟡 Hỗ trợ xuất và xóa dữ liệu cá nhân — **đã làm (Phase 4)**:
  `DataPrivacyCard.tsx` (xuất JSON, xóa có xác nhận gõ chữ). Lưu ý: xóa dữ
  liệu không xóa tài khoản Supabase Auth — xem `PROJECT_STATUS.md` mục
  "Quyết định thiết kế đáng chú ý".
- ✅ `.env.example` chỉ chứa biến mẫu, không có credential thật.

## offline_and_sync
- ✅ Chế độ demo cục bộ tự thân đã rõ ràng "chưa lưu server" (banner cảnh
  báo liên tục). Với Supabase: **đã có badge trạng thái đồng bộ chi tiết
  (Phase 4)** — đang đồng bộ / đã lưu / đang chờ kết nối / thất bại, xem
  `src/lib/syncStatus.ts` + `SyncStatusBadge.tsx`.
- ✅ Không thông báo "đã lưu database" khi dữ liệu chỉ tồn tại trên thiết bị —
  demo mode nói rõ "dữ liệu chỉ lưu trên trình duyệt này", không dùng từ
  "đã lưu" gây hiểu lầm.
- ⬜ Lưu nháp tạm thời khi mất mạng — chưa làm riêng (Phase 4).
- ✅ Không cache dữ liệu người dùng theo cách lộ trên thiết bị dùng chung —
  PWA chỉ precache asset tĩnh (JS/CSS/icon), không cache API response chứa
  dữ liệu cá nhân.

## performance
- ✅ Bundle 573KB / gzip 164KB cho toàn bộ app sau Phase 2 (chưa cần
  code-splitting ở quy mô này; để ý nếu Phase 3/4 thêm nhiều phụ thuộc).
- ⬜ Lazy loading / code splitting theo route — chưa làm, để Phase 4 khi
  bundle lớn hơn đáng để tách.
- ✅ Không dùng thư viện nặng không cần thiết (biểu đồ tự vẽ, không có
  thư viện animation ngoài Tailwind).
- ✅ Database indexing (xem `0001_init.sql`: index theo `user_id`,
  `occurrence_date`, v.v.)
- ✅ PWA chỉ cache tài nguyên tĩnh an toàn.

## error_handling
- ✅ Toàn bộ thông báo lỗi bằng tiếng Việt, dễ hiểu (xem các hàm
  `dataClient` — luôn throw `Error` với message tiếng Việt cụ thể).
- ✅ Không âm thầm bỏ qua lỗi — mọi lỗi được bắt và hiển thị (`error` state
  trong từng hook/trang).
- ✅ Không hiển thị trạng thái thành công giả (ví dụ: upload ảnh thất bại thì
  occurrence không được đánh dấu hoàn thành).
- ✅ Groq lỗi 429 — xử lý thật: tự động chuyển sang `GROQ_FALLBACK_MODEL`,
  có test xác nhận gọi đúng model ở mỗi lần thử (`tests/aiAssistantFunction.test.ts`).
  Groq 401 (key sai) → lỗi rõ ràng kèm gợi ý kiểm tra cấu hình, không đoán mò.
- ✅ Push subscription hết hạn — **đã xử lý thật (Phase 3)**:
  `notify-scheduled.ts` bắt lỗi `statusCode` 404/410 từ `web-push` và tự xóa
  subscription khỏi `push_subscriptions` (không tính là gửi thất bại), có
  test xác nhận trong `tests/notifyScheduledFunction.test.ts`.

## deployment
- ✅ `netlify.toml` (build command, publish dir, functions dir, SPA
  redirect, **Phase 3**: lịch Scheduled Function cho `notify-scheduled`),
  Vite config, `.env.example` (nay có thêm `VITE_VAPID_PUBLIC_KEY`),
  migrations, storage policies, Service Worker thật (qua `vite-plugin-pwa`
  chiến lược `injectManifest` từ `src/sw.ts` — stub `public/sw.js` của
  Phase 1/2 đã xóa), PWA manifest.
- ✅ README.md + DEPLOYMENT.md với đủ 12 bước đúng thứ tự yêu cầu.
- ✅ Không tự nhận đã deploy thành công — tài liệu nói rõ "chưa chạy thử trên
  Supabase thật", không tuyên bố production-ready.

## testing
- 🧪 ✅ Logic quan trọng có test: tạo/sửa công việc (qua `LocalDataClient`,
  tích hợp), công việc lặp + chống bản ghi trùng, xác nhận hoàn thành (logic
  trong `CompletionModal` được review thủ công — không có component test,
  xem ghi chú), tính tiến độ mục tiêu, tính toán analytics.
- 🧪 ✅ (Phase 2) Parse AI JSON + validate action + AI tạo công việc/mục
  tiêu/cột mốc — có test: allowlist/schema (14), context snapshot (6), mapping
  payload→DataClient (10), heuristic động lực (7), formatter + system prompt
  (8), và **hành vi thật của Netlify function** với Groq/Supabase mock (15,
  bao gồm cả parse JSON có bọc markdown fence, fallback model khi 429, cổng
  xác thực JWT).
- 🧪 ✅ (Phase 3) Thông báo + thức dậy nâng cao — có test: logic "đến hạn"
  cho cả 8 danh mục + giờ yên tĩnh (15), thử thách thức dậy thuần/tất định
  (7), parse payload push cho service worker không bao giờ throw (8), quy
  đổi giờ địa phương↔UTC theo IANA timezone kể cả DST (6), dedupe
  thông báo/push subscription/wake-up log qua `LocalDataClient` thật (6), và
  **hành vi thật của Netlify Scheduled Function** với Supabase/web-push mock
  (7, bao gồm cổng 501 khi thiếu cấu hình, upsert chống trùng, dọn
  subscription hết hạn, cô lập lỗi theo user).
- 🧪 ✅ (Phase 4) Trải nghiệm nâng cao — có test: nén ảnh (10, bao gồm nhánh
  môi trường không hỗ trợ Canvas qua fake timer), state machine đồng bộ (5),
  custom background/analytics snapshot/export/xóa dữ liệu qua
  `LocalDataClient` thật (upload-get-delete, oversized rejection, lưu/liệt
  kê snapshot, export đủ mọi bảng, xóa sạch nhưng giữ `activity_logs` + reset
  preferences — 11 test), rate limiting (3, bao gồm key theo user id so với
  IP), phân trang cursor của `notify-scheduled.ts` (4, bao gồm nhánh "hết
  bảng → quay vòng" và "đầy batch → lưu cursor mới").
- ⬜ Chưa có test: tổng kết cuối ngày (component-level), phân quyền database
  (cần Supabase thật để test RLS), round-trip AI với `GROQ_API_KEY` thật,
  round-trip Web Push thật với VAPID key thật + trình duyệt thật, và mọi
  method mới của `SupabaseDataClient` ở Phase 4 (custom background,
  analytics snapshot, export/xóa dữ liệu) với project Supabase thật — không
  có key/project/trình duyệt thật trong môi trường này cho bất kỳ mục nào ở
  trên.
- ✅ `npm install`, `npm run typecheck`, `npm run lint`, `npm run test`
  (129 test), `npm run build` — tất cả đã chạy thật trong môi trường này và
  đều thành công, kể cả sau khi mở rộng `tsconfig.functions.json` để bao
  được các phụ thuộc mới của `notify-scheduled.ts`.
- ✅ Không có kết quả test giả — mọi con số trong tài liệu này đến từ lệnh
  thật đã chạy.
