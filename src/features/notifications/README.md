# Notifications & Wake-up (Phase 3 — đã triển khai)

Thư mục này chứa phần client của hệ thống thông báo và xác nhận thức dậy
nâng cao. Logic "thông báo nào đang đến hạn" KHÔNG nằm ở đây — nó sống ở
`src/lib/notificationEngine.ts` (hàm thuần `buildDueNotifications`), được
dùng chung bởi cả client (polling trong tab đang mở) lẫn backend
(`netlify/functions/notify-scheduled.ts`, chạy định kỳ kể cả khi không ai
mở app). Chung một nguồn logic để tránh lệch pha giữa client/server — cùng
rủi ro đã từng gặp với `recurrence.ts` so với RPC `ensure_task_occurrences`.

## Các file

- `useNotifications.ts` — hook trung tâm thông báo trong ứng dụng. Poll mỗi
  60 giây, gọi `buildDueNotifications`, ghi vào `notifications` qua
  `dataClient.createNotificationIfAbsent` (idempotent theo `dedupeKey`), và
  hiển thị `new Notification(...)` ở foreground nếu trình duyệt đã cấp
  quyền. Đây là tầng "trong tab đang mở" — không thay thế Web Push.
- `usePushSubscription.ts` — luồng đăng ký/hủy đăng ký Web Push thật
  (`PushManager.subscribe`/`getSubscription`), lưu subscription vào
  `push_subscriptions` qua `dataClient.savePushSubscription`. Trạng thái:
  `unsupported` (trình duyệt không hỗ trợ Push API) | `no-key-configured`
  (thiếu `VITE_VAPID_PUBLIC_KEY`) | `unsubscribed` | `subscribed`.
- `NotificationBell.tsx` — chuông thông báo + badge chưa đọc + panel danh
  sách, "đánh dấu đã đọc tất cả", nút xin quyền trình duyệt. Mounted toàn cục
  trong `AppLayout`.

Chế độ thức dậy nâng cao nằm ở `src/features/wakeup/` (hook `useWakeUp`,
`WakeUpModal`, `WakeUpGate`) — dùng thử thách nhỏ thuần/tất định từ
`src/lib/wakeupChallenge.ts` (seed theo ngày, không cần thư viện ngoài).

## Những gì cần có thật để Web Push hoạt động nền (khi app đã đóng)

Việc hiện thông báo trong tab đang mở (`useNotifications`) hoạt động ngay ở
chế độ demo (local) lẫn Supabase, không cần cấu hình gì thêm. Nhưng để nhận
thông báo đẩy thật sự khi đã đóng app/trình duyệt, cần TOÀN BỘ:

1. Một project Supabase thật đang chạy (không phải demo/local).
2. Cặp khóa VAPID (`npx web-push generate-vapid-keys`): `VAPID_PUBLIC_KEY` +
   `VAPID_PRIVATE_KEY` + `VAPID_SUBJECT` cấu hình trên Netlify (biến môi
   trường server), và `VITE_VAPID_PUBLIC_KEY` (= VAPID_PUBLIC_KEY) cấu hình
   ở build time cho frontend.
3. Site đã deploy lên Netlify (Scheduled Functions không chạy ở `vite dev`
   cục bộ) — xem `netlify.toml` (`notify-scheduled` chạy mỗi 15 phút) và
   `netlify/functions/README.md`.

Nếu thiếu bất kỳ điều kiện nào ở trên, `notify-scheduled.ts` trả về 501 với
thông báo lỗi rõ ràng thay vì giả vờ đã gửi — đúng quy ước "trung thực" của
dự án (xem `ai-assistant.ts`).
