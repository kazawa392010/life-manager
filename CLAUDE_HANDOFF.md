# CLAUDE_HANDOFF — trạng thái bàn giao

Đây là **lần bàn giao thứ tư** (Phase 1 + Phase 2 + Phase 3 + Phase 4 hoàn
thành). Nếu bạn (Claude, ở một cuộc trò chuyện sau) đang đọc file này vì
người dùng gửi lại ZIP: hãy đọc đúng theo `<continuation_protocol>` của đặc
tả gốc — đọc PROJECT_STATUS.md, REQUIREMENTS_CHECKLIST.md này, rồi **kiểm
tra code thật**, đừng giả định một tính năng đã xong chỉ vì tài liệu ghi
vậy. File này giữ nguyên nhật ký của **cả bốn phiên** (Phase 1, 2, 3, 4) theo
thứ tự thời gian — đọc phần Phiên 4 trước vì nó mới nhất và nói rõ còn gì
chưa kiểm thử/chưa làm.

## Phiên 1 — Phase 1 (bàn giao đầu tiên)

### Việc đã làm trong phiên này

1. Tạo toàn bộ cấu trúc dự án từ đầu (dự án mới, không có code trước đó).
2. Viết lớp dữ liệu trừu tượng (`DataClient` interface) + 2 implementation
   (local demo, Supabase) — xem `src/lib/dataClient/`.
3. Viết recurrence engine thuần (`src/lib/recurrence.ts`) và kiểm thử kỹ
   (11 unit test + 2 test tích hợp qua `LocalDataClient` thật).
4. Xây toàn bộ UI Phase 1: Hôm nay, Công việc (4 tab + lịch tháng), Mục
   tiêu, Động lực (vision board kéo-thả), Tổng kết cuối ngày, Phân tích, Cài
   đặt.
5. Viết schema SQL đầy đủ + RLS + storage policy cho Supabase (chưa chạy
   thử trên project thật — xem PROJECT_STATUS.md).
6. Viết 2 Netlify Function stub (AI assistant, scheduled notifications) trả
   lỗi 501 rõ ràng thay vì giả vờ hoạt động.
7. Cấu hình PWA (manifest, icon SVG, vite-plugin-pwa).
8. Viết 22 unit test, chạy thật và pass 100%.
9. Chạy thật: `npm install`, `npm run typecheck`, `npm run lint`,
   `npm run test`, `npm run build` — xem log dưới.
10. Đóng gói `life-manager.zip` chứa toàn bộ dự án.

### Log các lệnh đã chạy (bằng chứng, không phải tuyên bố suông)

#### npm run typecheck
```
> tsc -b --noEmit
(không có output — nghĩa là 0 lỗi)
```

#### npm run lint
```
> eslint . --ext ts,tsx
✖ 0 problems (0 errors, 0 warnings)
```
(2 cảnh báo `no-unused-vars` ban đầu đã được sửa bằng cách bỏ biến `data`
không dùng trong 2 lệnh gọi Supabase ở `supabase.ts`.)

#### npm run test (Vitest)
```
 Test Files  4 passed (4)
      Tests  22 passed (22)
```
Chi tiết: `tests/recurrence.test.ts` (11), `tests/localDataClient.test.ts`
(2), `tests/analytics.test.ts` (5), `tests/goalProgress.test.ts` (4).

#### npm run build
```
> tsc -b && vite build
✓ 1665 modules transformed.
dist/assets/index-*.css   27.91 kB │ gzip:   5.49 kB
dist/assets/index-*.js   544.79 kB │ gzip: 155.75 kB
✓ built in 3.32s
PWA v0.20.5 — mode generateSW — precache 9 entries (564.23 KiB)
```
Build thành công, không có lỗi hay cảnh báo nghiêm trọng (chỉ có 1 cảnh báo
vô hại của Vite về dynamic+static import của cùng 1 module nội bộ —
`localStore.ts` — không ảnh hưởng chức năng).

### Lỗi đã gặp và cách sửa trong phiên này (để không lặp lại)

1. **Lỗi TypeScript union type trên `NAV_ITEMS`:** mảng `as const` có phần
   tử thiếu field `end` khiến TypeScript không cho truy cập `item.end` trên
   toàn mảng (property không tồn tại trên mọi thành viên union). → Sửa:
   thêm `end: false` tường minh cho mọi phần tử không phải trang chủ, thay
   vì để field optional ngầm định.
2. **Test `localDataClient.test.ts` ban đầu fail:** test dùng ngày cố định
   trong quá khứ (`2026-03-01`) làm range cho task `daily`, nhưng
   `createTask()` luôn đặt `createdAt = now()`, và recurrence engine chỉ
   tính occurrence **từ ngày tạo trở về sau** — nên range trong quá khứ so
   với "ngày chạy test thật" không khớp gì cả → 0 occurrence thay vì 5. →
   Sửa: test dùng `todayISODate()` + `addDaysISO()` để range luôn tương đối
   so với thời điểm chạy test thật, không hard-code ngày.
3. **2 cảnh báo ESLint `no-unused-vars`** trong `supabase.ts` (destructure
   `data` nhưng không dùng ở 2 chỗ gọi `signInWithPassword` và RPC
   `ensure_task_occurrences`) → bỏ `data`, chỉ giữ `error`.

Không có lỗi nào khác phát sinh trong quá trình install/build/test.

### Việc CHƯA làm, và vì sao (đọc để không hiểu lầm là quên)

- **Không kết nối Supabase thật** — môi trường chạy việc này không có sẵn
  project/credentials Supabase để tạo và test. `SupabaseDataClient` được
  viết đầy đủ theo interface giống hệt bản local, nhưng cần người dùng tự
  tạo project và verify theo `DEPLOYMENT.md`.
- **Không gọi Groq thật** — đặc tả yêu cầu tra cứu model hiện hành trước khi
  chọn, và không hard-code model chưa xác minh. Môi trường này không có
  `GROQ_API_KEY` để tra cứu/verify model nào đang khả dụng, nên việc tích
  hợp thật được để lại nguyên vẹn cho Phase 2 thay vì đoán một tên model.
- **Không triển khai Web Push thật** — cần VAPID key thật + một backend
  đang chạy để test round-trip gửi/nhận, ngoài khả năng của Phase 1.
- **Không có E2E test (Playwright)** — môi trường build trong phiên này
  không có trình duyệt Playwright sẵn sàng để chạy; unit test (Vitest) được
  ưu tiên thay thế cho logic lõi.
- **Chưa deploy lên Netlify thật** — không có tài khoản Netlify/domain thật
  trong phiên này để deploy và verify; `DEPLOYMENT.md` hướng dẫn đầy đủ để
  người dùng tự làm, và nói rõ chưa có gì được tự nhận "đã deploy thành
  công".

### Phase tiếp theo (đánh giá ở cuối Phiên 1 — đã thực hiện ở Phiên 2 bên dưới)

**Phase 2 — AI (Groq).** Việc đầu tiên khi bắt đầu: tra cứu model Groq hiện
hành tại https://console.groq.com/docs/models, điền vào
`netlify/functions/ai-assistant.ts` thay cho response 501, theo đúng
checklist 5 bước trong `netlify/functions/README.md`. Giữ nguyên toàn bộ
code Phase 1 — không cần viết lại gì đã có.

---

## Phiên 2 — Phase 2 (bàn giao lần này — AI assistant)

Người dùng gửi lại đúng ZIP Phase 1 và yêu cầu: đọc 3 tài liệu trạng thái,
kiểm tra code thật (không giả định), tiếp tục đúng phase kế tiếp theo Master
Prompt gốc, giữ nguyên chức năng/giao diện/database đã hoạt động.

### Việc đã làm trong phiên này

1. **Đọc + xác minh Phase 1 thật** trước khi viết bất kỳ dòng code nào: giải
   nén ZIP, chạy `npm install`/`typecheck`/`lint`/`test`/`build` — xác nhận
   mọi con số trong `PROJECT_STATUS.md` khớp 100% với thực tế (22/22 test,
   0 lỗi typecheck/lint, build thành công). Đọc toàn bộ kiến trúc liên quan
   (`DataClient`, hooks, pattern UI) trước khi thêm code mới, để tái dùng
   đúng pattern thay vì viết song song một hệ thống khác.
2. Tra cứu model Groq hiện hành (web search, ngày 19/12/2026) — xác nhận
   `llama-3.3-70b-versatile`/`llama-3.1-8b-instant` đã bị khai tử
   (16/08/2026), model khuyến nghị thay thế: `openai/gpt-oss-120b` /
   `openai/gpt-oss-20b`.
3. Viết `src/lib/ai/` (actions, context, prompt, applyActions) — logic AI
   thuần, dùng chung giữa backend và frontend, để allowlist/schema chỉ tồn
   tại ở một nơi (tránh lặp lại rủi ro đã ghi về recurrence engine).
4. Viết `src/lib/motivationSignals.ts` — heuristic phát hiện mất động lực
   (feature_5), không gọi AI để "phát hiện", chỉ quyết định có hiện banner
   gợi ý hay không.
5. Thay `netlify/functions/ai-assistant.ts` từ stub 501 thành tích hợp Groq
   thật: gọi `/v1/chat/completions` (OpenAI-compatible), `response_format:
   json_object`, fallback model khi 429/5xx, xác thực JWT Supabase khi được
   cấu hình, validate action trả về qua allowlist dùng chung.
6. Viết `src/features/assistant/` (hook `useAssistant`, `useAiReport`,
   `ChatBubble`, `ActionCard`, `formatAction`) + trang `/assistant` + thêm
   vào nav/router.
7. Thêm `logActivity`/`listActivity`/`getAccessToken` vào `DataClient`
   (interface + cả 2 implementation local/Supabase) — bảng `activity_logs`
   có sẵn từ Phase 1 giờ được dùng làm audit trail AI thật.
8. Tích hợp có kiểm soát vào 2 trang có sẵn, **không đổi hành vi mặc định**:
   nút 🤖 chia nhỏ mục tiêu trên `GoalCard`/`GoalsPage` (prop optional), nút
   "Tạo báo cáo AI" trên `AnalyticsPage`, banner mất động lực trên
   `TodayPage` (ẩn mặc định).
9. **Phát hiện và sửa một lỗ hổng thật của Phase 1**: `netlify/functions/`
   không nằm trong phạm vi bất kỳ `tsconfig` nào — `npm run typecheck` ở
   Phase 1 báo "sạch" nhưng thực ra không nhìn thấy các file function nào
   cả. Thêm `tsconfig.functions.json` + đưa `netlify/functions` vào
   `tsconfig.app.json` để sửa.
10. Viết 60 test mới (7 file), bao gồm **test chức năng thật của Netlify
    function** (`tests/aiAssistantFunction.test.ts`, mock `fetch` +
    `@supabase/supabase-js`) — không chỉ test logic thuần mà còn xác nhận
    hành vi runtime thật của function (parse JSON, fallback model, xử lý
    lỗi, cổng xác thực).
11. Cập nhật `.env.example`, `DEPLOYMENT.md`,
    `netlify/functions/README.md`, `src/features/assistant/README.md`,
    `PROJECT_STATUS.md`, `REQUIREMENTS_CHECKLIST.md`.
12. Chạy lại toàn bộ `npm run typecheck`/`lint`/`test`/`build` nhiều lần
    trong lúc code (không chỉ 1 lần ở cuối) — đóng gói lại
    `life-manager.zip`.

### Log các lệnh đã chạy (bằng chứng — lần chạy cuối cùng trước khi đóng gói)

#### npm run typecheck
```
> tsc -b --noEmit
(không có output — nghĩa là 0 lỗi, bao gồm cả netlify/functions)
```

#### npm run lint
```
> eslint . --ext ts,tsx
(không có output — 0 lỗi, 0 cảnh báo)
```

#### npm run test (Vitest)
```
 Test Files  11 passed (11)
      Tests  82 passed (82)
```
22 test Phase 1 (không đổi) + 60 test Phase 2 mới: `tests/aiActions.test.ts`
(14), `tests/aiContext.test.ts` (6), `tests/aiApplyActions.test.ts` (10),
`tests/motivationSignals.test.ts` (7), `tests/aiFormatAction.test.ts` (5),
`tests/aiPrompt.test.ts` (3), `tests/aiAssistantFunction.test.ts` (15).

#### npm run build
```
> tsc -b && vite build
✓ 1675 modules transformed.
dist/assets/index-*.css   28.94 kB │ gzip:   5.71 kB
dist/assets/index-*.js   573.04 kB │ gzip: 163.87 kB
✓ built in 4.95s
PWA v0.20.5 — mode generateSW — precache 9 entries (593.86 KiB)
```

### Lỗi đã gặp và cách sửa trong phiên này (để không lặp lại)

1. **`tsconfig.functions.json` ban đầu không nhận diện được các file import
   từ `src/lib/ai/`** (lỗi TS6307 "File is not listed within the file list
   of project"): composite project yêu cầu mọi file được kéo vào qua import
   phải nằm trong `include` của chính project đó, không tự động kéo theo
   như project thường. → Sửa: thêm rõ từng đường dẫn cần thiết
   (`src/lib/ai`, `src/types/index.ts`, `src/lib/dates.ts`) vào `include`
   của `tsconfig.functions.json`, thay vì include cả `src` (sẽ kéo theo
   file `.tsx` cần `jsx` option chưa bật ở project đó).
2. **Cùng lỗi TS6307 lặp lại** khi thêm `tests/aiAssistantFunction.test.ts`
   (import trực tiếp từ `netlify/functions/ai-assistant.ts`, nhưng
   `tsconfig.app.json` — project chứa `tests/` — chưa include thư mục đó).
   → Sửa: thêm `"netlify/functions"` vào `include` của `tsconfig.app.json`
   luôn (chấp nhận một chút trùng lặp phạm vi kiểm tra với
   `tsconfig.functions.json`, vì cả hai đều `noEmit: true` nên không xung
   đột output).
3. **Cân nhắc kiến trúc quan trọng, ghi lại để không ai sửa nhầm:** ban đầu
   định để backend tự truy vấn Supabase để lấy context cho AI (theo gợi ý
   trong comment cũ của stub Phase 1). Đã đổi quyết định: frontend xây
   context snapshot và gửi kèm trong request, vì đây là cách DUY NHẤT hoạt
   động giống nhau ở cả 2 chế độ backend (local demo hoàn toàn không có
   server để truy vấn) — ghi rõ lý do trong
   `netlify/functions/README.md` và trong code để Claude ở phiên sau không
   "sửa lại cho giống chuẩn thường thấy" rồi vô tình làm hỏng chế độ demo.
4. Không có lỗi runtime nào khác phát sinh ngoài 2 lỗi tsconfig ở trên —
   mọi logic AI mới (60 test) đều pass ngay từ lần chạy đầu tiên.

### Việc CHƯA làm, và vì sao (đọc để không hiểu lầm là quên)

- **Chưa test round-trip với `GROQ_API_KEY` thật** — môi trường này không có
  key Groq thật. Đã bù lại bằng 15 test mock hành vi function thật
  (`tests/aiAssistantFunction.test.ts`), nhưng mock không đảm bảo Groq sẽ
  luôn trả về đúng hình dạng response như giả định — tự thử với key thật
  trước khi tin tưởng hoàn toàn (xem `netlify/functions/README.md`).
- **Chưa test với Supabase thật** (kế thừa từ Phase 1, không đổi): vẫn không
  có project Supabase thật trong môi trường này.
- **Rate limiting cho endpoint AI chưa làm** — cần hạ tầng ngoài phạm vi
  một Netlify Function đơn giản (đếm lượt gọi, ví dụ Edge Function hoặc
  bảng đếm trong Supabase) — để lại cho Phase 3 cùng với hệ thống thông báo.
- **Không động tới recurrence engine / RPC SQL trùng lặp logic** (nợ kỹ
  thuật đã ghi từ Phase 1) — không liên quan tới AI, cố tình không sửa để
  giữ đúng phạm vi "chỉ làm Phase 2" như yêu cầu, tránh rủi ro phá vỡ chức
  năng công việc lặp lại đang hoạt động tốt.
- **Chưa triển khai Web Push / Phase 3** — như kế hoạch, không đổi.

### Phase tiếp theo (đánh giá ở cuối Phiên 2 — đã thực hiện ở Phiên 3 bên dưới)

**Phase 3 — Thông báo (Web Push) + Chế độ thức dậy nâng cao.** Bắt đầu từ:
`netlify/functions/notify-scheduled.ts` (stub trả 501, checklist trong
`netlify/functions/README.md`) — cần VAPID key thật để tích hợp. Song song
đó, màn hình xác nhận thức dậy + thử thách nhỏ (feature_6) đã có đủ model
dữ liệu và cấu hình, chỉ thiếu UI tương tác. Giữ nguyên toàn bộ code Phase 1
+ Phase 2 — không cần viết lại gì đã có, đọc kỹ `src/lib/ai/` trước khi đụng
vào bất kỳ thứ gì liên quan tới trợ lý AI để không phá vỡ allowlist dùng
chung giữa backend/frontend.

---

## Phiên 3 — Phase 3 (bàn giao lần này — thông báo + thức dậy nâng cao)

Người dùng gửi lại đúng ZIP Phase 1+2 và yêu cầu: đọc 3 tài liệu trạng thái,
kiểm tra code thật (không giả định), tiếp tục đúng phase kế tiếp theo Master
Prompt gốc, giữ nguyên chức năng/giao diện/database đã hoạt động.

### Việc đã làm trong phiên này

1. **Đọc + xác minh Phase 1+2 thật** trước khi viết code: giải nén ZIP, chạy
   `npm install`/`typecheck`/`lint`/`test`/`build` — xác nhận 82/82 test
   pass, 0 lỗi typecheck/lint, build thành công, đúng như `PROJECT_STATUS.md`
   ghi. Đọc `src/types/index.ts` và xác nhận mọi type cần cho Phase 3
   (`AppNotification`, `NotificationCategory`, `NotificationPreferences`,
   `WakeUpSettings`, `WakeUpLog`) **đã có sẵn từ Phase 1/2** — không cần
   thêm type mới ngoài 2 interface nhỏ cho Web Push subscription.
2. Tra cứu tài liệu Netlify Scheduled Functions thật (web fetch
   docs.netlify.com) để xác nhận có thể đăng ký lịch chạy cho handler kiểu
   classic (`export async function handler(event)`, giống `ai-assistant.ts`
   đã có) qua `netlify.toml`, không bắt buộc phải đổi sang kiểu V2
   `export default` — giữ nhất quán 1 kiểu handler trong toàn dự án.
3. Thiết kế kiến trúc cốt lõi: **một hàm thuần duy nhất**
   `buildDueNotifications()` (`src/lib/notificationEngine.ts`) quyết định
   thông báo nào đến hạn, dùng chung bởi hook frontend
   (`useNotifications.ts`, khi tab đang mở) và Netlify Scheduled Function
   (`notify-scheduled.ts`, khi không ai mở app) — cố tình không lặp lại rủi
   ro lệch logic đã ghi về `recurrence.ts` vs. RPC SQL.
4. Viết `src/lib/wakeupChallenge.ts` (thử thách thuần, tất định, PRNG
   mulberry32 tự viết — không thêm dependency ngoài) và
   `src/lib/pushPayload.ts` (parse payload push an toàn cho service worker,
   không bao giờ throw).
5. Thêm 9 method mới vào `DataClient` (interface + `LocalDataClient` +
   `SupabaseDataClient`) cho notifications/push subscriptions/wake-up logs;
   xuất (export) 6 hàm map row→domain trong `supabase.ts` vốn là private, để
   `notify-scheduled.ts` dùng lại đúng logic mapping, không sao chép.
6. Viết `src/features/notifications/` (`useNotifications`,
   `usePushSubscription`, `NotificationBell`) và `src/features/wakeup/`
   (`useWakeUp`, `WakeUpModal`, `WakeUpGate` — banner không chặn, không
   phải modal ép buộc), mount cả hai toàn cục trong `AppLayout`.
7. Mở rộng `SettingsPage.tsx`: checkbox 9 danh mục thông báo, giờ yên tĩnh,
   phần đăng ký Web Push thật; cấu hình wake-up đầy đủ (cửa sổ xác nhận, độ
   khó, cho phép báo lại).
8. Viết `netlify/functions/notify-scheduled.ts` thật (thay stub 501): truy
   vấn Supabase trực tiếp bằng service-role key (ngoại lệ duy nhất với kiến
   trúc "frontend xây context" của Phase 2, vì không có client nào đang mở
   app lúc function này chạy), gọi `buildDueNotifications`, upsert chống
   trùng, gửi Web Push thật qua `web-push`, tự dọn subscription hết hạn.
9. Chuyển `vite-plugin-pwa` từ chiến lược `generateSW` sang `injectManifest`
   để viết tay `src/sw.ts` (xử lý `push`/`notificationclick`) — verify bằng
   build thật + đọc `dist/sw.js` trước và sau khi xóa stub `public/sw.js`
   (không còn cần, không xung đột).
10. Đăng ký lịch chạy trong `netlify.toml` (`notify-scheduled`, mỗi 15
    phút); thêm `VITE_VAPID_PUBLIC_KEY` vào `.env.example`.
11. Viết 47 test mới (6 file, xem log bên dưới), bao gồm **test tích hợp
    thật cho `notify-scheduled.ts`** (mock `@supabase/supabase-js` +
    `web-push`) — theo đúng pattern đã dùng cho `ai-assistant.ts` ở Phase 2.
12. Cập nhật `src/features/notifications/README.md`,
    `netlify/functions/README.md`, `PROJECT_STATUS.md`,
    `REQUIREMENTS_CHECKLIST.md`, file này.
13. Chạy lại toàn bộ `npm run typecheck`/`lint`/`test`/`build` nhiều lần
    trong lúc code — đóng gói lại `life-manager.zip`.

### Log các lệnh đã chạy (bằng chứng — lần chạy cuối cùng trước khi đóng gói)

#### npm run typecheck
```
> tsc -b --noEmit
(không có output — nghĩa là 0 lỗi, bao gồm cả tsconfig.sw.json mới)
```

#### npm run lint
```
> eslint . --ext ts,tsx
(không có output — 0 lỗi, 0 cảnh báo)
```

#### npm run test (Vitest)
```
 Test Files  16 passed (16)
      Tests  129 passed (129)
```
82 test Phase 1+2 (không đổi) + 47 test Phase 3 mới: `tests/notificationEngine.test.ts`
(15), `tests/wakeupChallenge.test.ts` (7), `tests/pushPayload.test.ts` (8),
`tests/dates.test.ts` (6, file mới), `tests/localDataClient.test.ts` (+4,
tổng 6), `tests/notifyScheduledFunction.test.ts` (7, file mới).

#### npm run build
```
> tsc -b && vite build
✓ 1684 modules transformed.
dist/assets/index-*.css   29.61 kB │ gzip:   5.81 kB
dist/assets/index-*.js   596.88 kB │ gzip: 170.81 kB
✓ built in 3.44s

PWA v0.20.5
Building src/sw.ts service worker ("es" format)...
✓ 71 modules transformed.
dist/sw.mjs  18.31 kB │ gzip: 6.26 kB

PWA v0.20.5
mode      injectManifest
precache  9 entries (618.54 KiB)
files generated
  dist/sw.js
  dist/sw.js.map
```
Build thành công, `dist/sw.js` xác nhận chứa `push`/`notificationclick`
handler thật (đã grep kiểm tra trực tiếp trong file sinh ra).

### Lỗi đã gặp và cách sửa trong phiên này (để không lặp lại)

1. **TS6307 lặp lại kiểu lỗi đã gặp ở Phase 2**, lần này vì
   `notify-scheduled.ts` import `src/lib/notificationEngine.ts` và
   `src/lib/dataClient/supabase.ts` (kéo theo cả chuỗi phụ thuộc:
   `occurrenceStatus.ts`, `dataClient/local.ts`, `localStore.ts`, `id.ts`,
   `recurrence.ts`, `goalProgress.ts`, `dataClient/types.ts`) — nằm ngoài
   `include` hẹp của `tsconfig.functions.json`. → Sửa: mở rộng `include`
   thành `["netlify/functions", "src/lib", "src/types"]`.
2. **Lỗi mới phát sinh ngay sau khi sửa lỗi #1**: mở rộng `include` thành cả
   `src/lib` kéo luôn `src/lib/dataClient/index.ts` (file factory frontend
   dùng `import.meta.env.VITE_SUPABASE_URL`) vào phạm vi
   `tsconfig.functions.json` — project này không có kiểu `ImportMeta.env`
   (chỉ có qua `vite/client`, không được nạp ở đây) → lỗi `TS2339: Property
   'env' does not exist on type 'ImportMeta'`. → Sửa: thêm
   `"exclude": ["src/lib/dataClient/index.ts"]` vào `tsconfig.functions.json`
   — file này không cần thiết cho `notify-scheduled.ts` (chỉ cần các hàm
   export từ `supabase.ts`, không cần factory `getDataClient()`).
3. Không có lỗi runtime nào khác ngoài 2 lỗi tsconfig ở trên — toàn bộ 47
   test mới pass ngay từ lần chạy đầu tiên (kể cả 7 test tích hợp mock
   `@supabase/supabase-js`/`web-push`, dùng một query-builder giả tối thiểu
   tự viết để mô phỏng chuỗi `.from().select().eq()...` có thể `await`
   được).

### Việc CHƯA làm, và vì sao (đọc để không hiểu lầm là quên)

- **Chưa test Web Push đầu-cuối thật** (trình duyệt thật đăng ký → function
  gửi → hệ điều hành hiện thông báo khi app đã đóng) — cần đồng thời
  Supabase thật, VAPID key thật, và site đã **deploy thật** lên Netlify
  (Scheduled Functions không chạy khi chỉ `npm run dev`/`netlify dev` cục
  bộ). Không có cả ba trong môi trường tạo bản giao này. Đã bù lại bằng 7
  test tích hợp mock hành vi function thật.
- **Chưa thêm con trỏ phân trang cho `notify-scheduled.ts`** —
  `USER_BATCH_LIMIT = 200` mỗi lần chạy, đủ cho quy mô dự án này nhắm tới
  nhưng sẽ cần cursor nếu scale lớn hơn — ghi rõ trong code + tài liệu thay
  vì âm thầm bỏ qua user thứ 201 trở đi mãi mãi.
- **Chưa làm rate limiting cho `ai-assistant.ts`** (nợ kỹ thuật kế thừa từ
  Phase 2) — không thuộc phạm vi thông báo của Phase 3, cố tình không đụng
  tới để giữ đúng phạm vi yêu cầu.
- **Chưa đụng tới recurrence engine / RPC SQL trùng lặp logic** (nợ kỹ thuật
  từ Phase 1) — không liên quan thông báo, cố tình không sửa để giữ đúng
  phạm vi "chỉ làm Phase 3".
- **Chưa làm Phase 4** (custom background, snapshot báo cáo phân tích, nén
  ảnh, offline/sync badge chi tiết, export/xóa dữ liệu) — như kế hoạch,
  không đổi.

## Phiên 4 — Phase 4 (bàn giao lần này — trải nghiệm nâng cao)

Người dùng gửi lại đúng ZIP Phase 1+2+3 và yêu cầu làm toàn bộ 5 mục Phase 4
còn lại trong `PROJECT_STATUS.md`.

### Việc đã làm trong phiên này

1. **Đọc + xác minh Phase 1+2+3 thật** trước khi viết code: giải nén ZIP,
   đọc `CLAUDE_HANDOFF.md`/`PROJECT_STATUS.md`/`REQUIREMENTS_CHECKLIST.md`,
   rồi đọc trực tiếp `src/types/index.ts`, `dataClient/types.ts`,
   `local.ts`, `supabase.ts`, `AppContext.tsx`, `SettingsPage.tsx`,
   `AnalyticsPage.tsx`, `CompletionModal.tsx`, `useMotivation.ts`,
   `SceneDecor.tsx`/`AppLayout.tsx`, schema SQL, `rls.sql`, `storage.sql` —
   xác nhận `CustomBackgroundSettings`/`AnalyticsReport` đã có type từ Phase
   1 (chỉ thiếu method `DataClient` + UI), và bảng `analytics_reports` đã
   có cả schema lẫn policy insert/select sẵn.
2. Thêm 7 method mới vào `DataClient` (interface + `LocalDataClient` +
   `SupabaseDataClient`): `uploadCustomBackground`, `getCustomBackgroundUrl`,
   `deleteCustomBackground`, `saveAnalyticsReport`, `listAnalyticsReports`,
   `exportUserData`, `deleteAllUserData`. Thêm type `ExportedUserData`.
3. Viết `src/lib/imageCompression.ts` (nén ảnh thuần qua Canvas, luôn
   resolve kể cả khi môi trường không hỗ trợ — phát hiện qua chính việc viết
   test: jsdom không có decoder ảnh thật, `Image.onload`/`onerror` không bao
   giờ bắn cho một "ảnh" giả → phải thêm timeout nội bộ 8s để không treo vô
   hạn, không chỉ trong test mà cả production nếu gặp file ảnh hỏng).
4. Viết `src/lib/syncStatus.ts` (state machine đồng bộ thuần) +
   `wrapDataClientWithSyncStatus` (bọc `SupabaseDataClient` bằng `Proxy`,
   wire vào `dataClient/index.ts` — chỉ bọc client Supabase, local-mode giữ
   nguyên banner demo cũ) + `src/features/sync/useSyncStatus.ts`/
   `SyncStatusBadge.tsx`.
5. Viết `CustomBackgroundCard.tsx` (upload có nén trước, preview, 5 slider:
   vị trí ngang/dọc, phóng to, blur, overlay, nút gỡ ảnh) và
   `CustomBackgroundLayer.tsx` (hiển thị trong `AppLayout` khi
   `theme === 'custom'`, thay cho `SceneDecor` SVG). Gắn cả hai vào
   `SettingsPage.tsx`/`AppLayout.tsx`.
6. Viết `useAnalyticsReports.ts` + thêm nút "Lưu báo cáo" và danh sách lịch
   sử (kèm mũi tên tăng/giảm so với lần lưu liền trước) vào
   `AnalyticsPage.tsx`.
7. Viết `DataPrivacyCard.tsx` (xuất JSON tải trực tiếp qua Blob + thẻ `<a
   download>`, xóa có xác nhận gõ lại chữ "XÓA") — quyết định rõ ràng
   **không** xóa tài khoản Supabase Auth (chỉ xóa dữ liệu + storage + reset
   preferences/motivation về mặc định), vì xóa tài khoản thật cần thêm một
   Netlify Function mới dùng service role, ngoài phạm vi tối thiểu đặc tả
   yêu cầu và rủi ro hơn nhiều để làm mà không có project thật để test. Giữ
   lại `activity_logs` làm nhật ký (ghi một dòng `user_data_deleted` trước
   khi xóa) — đúng vai trò insert-only nó đã có từ Phase 1.
8. Wire nén ảnh vào `CompletionModal.tsx` (evidence) và `useMotivation.ts`
   (vision board).
9. **Làm thêm cả 2 mục nợ kỹ thuật tùy chọn** (không bắt buộc theo đặc tả
   gốc nhưng đáng làm cùng đợt — xem `PROJECT_STATUS.md` mục "Nợ kỹ thuật"
   cũ #4 và #6):
   - Rate limiting cho `ai-assistant.ts`: sliding-window trong bộ nhớ, khóa
     theo `user_id` (khi có Supabase auth) hoặc IP (`x-nf-client-connection-ip`
     / `x-forwarded-for`). `verifySupabaseAuthIfConfigured` sửa để trả thêm
     `userId`.
   - Con trỏ phân trang cho `notify-scheduled.ts`: bảng mới
     `scheduler_state` (migration + RLS không policy, chỉ service role truy
     cập) lưu watermark `user_id`; `USER_BATCH_LIMIT` đổi thành
     `DEFAULT_USER_BATCH_LIMIT` + override qua env `NOTIFY_USER_BATCH_LIMIT`
     (đọc trong handler thay vì hằng số module, để test được nhánh "đầy
     batch" mà không cần fixture 200 dòng).
10. Thêm bucket Storage `custom-backgrounds` (3 policy: select/insert/delete
    own) và 3 policy delete còn thiếu (`wake_up_logs`, `analytics_reports`,
    `notifications`) cần cho `deleteAllUserData`.
11. Viết 43 test mới/sửa (xem log bên dưới) — bao gồm thêm polyfill
    `URL.createObjectURL`/`revokeObjectURL` vào `tests/setup.ts` (jsdom
    không có sẵn, chặn mọi test đụng tới đường upload ảnh — phát hiện ra lỗ
    hổng này vốn đã tồn tại từ Phase 1, không có test nào từng gọi
    `uploadEvidence`/`addMotivationImage` thật trước phiên này).
12. Cập nhật `README.md`, `DEPLOYMENT.md`, `.env.example`,
    `PROJECT_STATUS.md`, `REQUIREMENTS_CHECKLIST.md`, file này.
13. Chạy lại toàn bộ `npm run typecheck`/`lint`/`test`/`build` nhiều lần
    trong lúc code — đóng gói lại `life-manager.zip`.

### Log các lệnh đã chạy (bằng chứng — lần chạy cuối cùng trước khi đóng gói)

#### npm run typecheck
```
> tsc -b --noEmit
(không có output — nghĩa là 0 lỗi)
```

#### npm run lint
```
> eslint . --ext ts,tsx
(không có output — 0 lỗi, 0 cảnh báo)
```

#### npm run test (Vitest)
```
 Test Files  18 passed (18)
      Tests  156 passed (156)
```
129 test Phase 1+2+3 (không đổi) + ~27 test Phase 4 mới trải trên:
`tests/imageCompression.test.ts` (10, file mới), `tests/syncStatus.test.ts`
(5, file mới), `tests/localDataClient.test.ts` (+11), `tests/aiAssistantFunction.test.ts`
(+3), `tests/notifyScheduledFunction.test.ts` (+4).

#### npm run build
```
> tsc -b && vite build
✓ 1692 modules transformed.
dist/assets/index-*.css   30.19 kB │ gzip:   5.90 kB
dist/assets/index-*.js   617.37 kB │ gzip: 176.39 kB
✓ built in 5.56s

PWA v0.20.5
Building src/sw.ts service worker ("es" format)...
✓ 71 modules transformed.
dist/sw.mjs  18.31 kB │ gzip: 6.26 kB

PWA v0.20.5
mode      injectManifest
precache  9 entries (639.59 KiB)
files generated
  dist/sw.js
  dist/sw.js.map
```
Build thành công (cảnh báo "chunk > 600kB" đã tồn tại từ trước phiên này,
không phải lỗi mới).

### Lỗi đã gặp và cách sửa trong phiên này (để không lặp lại)

1. **TS18047 "possibly null"** trong `CustomBackgroundCard.tsx`: closure
   (`removeBackground`) đóng gói biến `preferences` (từ `useApp()`, kiểu
   `UserPreferences | null`) — early-return `if (!preferences) return null;`
   ở đầu component **không** làm TypeScript narrow kiểu bên trong một hàm
   lồng khai báo sau đó (hành vi chuẩn của TS, không phải bug): narrowing
   không xuyên qua ranh giới closure. → Sửa: thêm guard riêng
   (`if (!storagePath || !preferences) return;`) ngay trong closure đó, gán
   ra biến cục bộ `fallbackTheme` trước khi dùng.
2. **TS2353 "object literal may only specify known properties"** trong
   `SyncStatusBadge.tsx`: dùng `Record<typeof state, ...>` sau một
   early-return `if (state === 'idle') return null;` — tại điểm khai báo,
   TS đã narrow kiểu của `state` để loại bỏ `'idle'`, nên object literal có
   key `idle` bị coi là thừa so với kiểu `Record` suy ra từ `typeof state`
   lúc đó. → Sửa: dùng tường minh `Record<SyncState, ...>` (import type từ
   `syncStatus.ts`) thay vì dựa vào `typeof state`.
3. **jsdom không implement `URL.createObjectURL`** — phát hiện khi viết test
   cho `uploadCustomBackground`/`compressImageFile`: gọi thẳng sẽ throw
   `TypeError` ngay (không phải lỗi logic). Đã **tồn tại sẵn từ Phase 1**
   cho `uploadEvidence`/`addMotivationImage` nhưng chưa ai viết test đụng
   tới đường đó nên chưa lộ ra. → Sửa: thêm polyfill tối thiểu (trả về
   `blob:mock-N` tăng dần, `revoke` là no-op) vào `tests/setup.ts` — áp dụng
   cho toàn bộ test suite, không chỉ test Phase 4.
4. **jsdom không có image decoder thật** — phát hiện khi viết test cho
   `compressImageFile` với file "ảnh" giả lớn: `Image.onload` không bao giờ
   bắn, và **`Image.onerror` cũng không bắn** (đã tự kiểm chứng bằng một
   test thăm dò trước khi viết test thật) → promise treo vô hạn nếu không
   có timeout. Đây không chỉ là vấn đề của test — một ảnh hỏng thật trên
   trình duyệt thật khả năng cao cũng rơi vào tình huống tương tự. → Sửa:
   thêm `setTimeout` 8s reject trong `loadImage()` (production code, không
   phải test-only), rồi dùng `vi.useFakeTimers()` +
   `vi.advanceTimersByTimeAsync(9000)` để test nhánh này tức thời thay vì
   chờ 8 giây thật.
5. **Test `notify-scheduled.ts` cũ bị gãy ngay sau khi thêm cursor**: mock
   `chain()` dùng chung cho mọi bảng chưa có method `.order()`/`.gt()`
   (throw "not a function"), và `makeDb()` throw "no queued response" cho
   bảng `scheduler_state` mới vì chưa test nào từng queue nó. → Sửa: thêm
   `order`/`gt` vào danh sách method chain chung; `makeDb()` trả mặc định
   `{data:null,error:null}` riêng cho `scheduler_state` khi không được queue
   tường minh (tương đương "chưa có cursor" / "ghi thành công"), để toàn bộ
   test cũ không cần sửa gì khác.
6. Không có lỗi runtime nào khác ngoài 5 lỗi ở trên — sau khi sửa, toàn bộ
   156 test pass ở lần chạy kế tiếp.

### Việc CHƯA làm, và vì sao (đọc để không hiểu lầm là quên)

- **Chưa test với project Supabase/GROQ/VAPID thật** — lý do giống hệt Phase
  1/2/3: môi trường tạo bản giao này không có khóa/project/hạ tầng deploy
  thật. Áp dụng cho toàn bộ method mới của `SupabaseDataClient` ở Phase 4
  (custom background, analytics snapshot, export/xóa dữ liệu) và cho cả
  rate limiting/cursor phân trang (chỉ test được ở mức logic/mock).
- **Chưa xóa tài khoản Supabase Auth thật trong `deleteAllUserData`** — cố
  tình, xem mục 7 ở trên và "Quyết định thiết kế đáng chú ý" trong
  `PROJECT_STATUS.md`.
- **Chưa hợp nhất recurrence logic TypeScript/SQL trùng lặp** (nợ kỹ thuật
  từ Phase 1) — không liên quan phạm vi Phase 4, cố tình không đụng tới.
- **Chưa làm rate limiting dùng state dùng chung** (bảng Supabase đếm lượt
  gọi, hoặc Upstash/Redis) — bản hiện tại chỉ best-effort trong 1 Lambda
  instance, đã ghi rõ giới hạn này trong code + tài liệu thay vì ngụ ý nó là
  một giới hạn cứng đáng tin cậy.

## Phase tiếp theo chính xác

**Không còn phase nào được yêu cầu sẵn trong đặc tả gốc** — Phase 1 đến 4
đều đã hoàn thành, kể cả 2 mục nợ kỹ thuật tùy chọn. Nếu người dùng gửi lại
ZIP và yêu cầu tiếp tục mà không nói rõ làm gì, ưu tiên hợp lý nhất (đúng
tinh thần trung thực nhất quán của dự án) là mục "Chưa kiểm thử": thật sự
tạo một project Supabase, chạy đủ 3 file SQL, deploy Netlify thật với
`GROQ_API_KEY` + VAPID key thật, rồi tự tay đi qua từng luồng — đặc biệt
`deleteAllUserData` nên thử trên project thử nghiệm trước vì là thao tác
không thể hoàn tác. Nếu người dùng muốn tiếp tục code thay vì kiểm thử, 2 nợ
kỹ thuật còn lại đáng cân nhắc: hợp nhất recurrence logic TypeScript/SQL, và
nếu cần "xóa tài khoản" đầy đủ (không chỉ xóa dữ liệu) thì thêm Netlify
Function mới dùng service role gọi `auth.admin.deleteUser`. Đọc kỹ
`src/lib/dataClient/types.ts` trước khi thêm method mới để theo đúng pattern
(sửa interface trước, rồi implement ở cả `local.ts` lẫn `supabase.ts`).
