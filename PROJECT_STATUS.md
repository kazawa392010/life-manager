# Trạng thái dự án Life Manager

Cập nhật: 27/12/2026

## Kiến trúc hiện tại

- Frontend: React + Vite + TypeScript + Tailwind, build ra `dist`.
- Hosting và API: Cloudflare Pages project `life-manager`, production branch `main`.
- API routes: Cloudflare Pages Functions tại `functions/api/*`.
- Database, Auth và Storage: Supabase project `life-manager`.
- AI: Pages Function `/api/ai-assistant`, gọi Groq từ phía server.
- Thông báo nền: Cloudflare Worker `life-manager-notify-cron` gọi Pages Function `/api/notify-scheduled` theo lịch Cron.
- PWA: service worker trong `src/sw.ts`.

Cloudflare Pages là nền tảng build và lưu trữ duy nhất của ứng dụng; GitHub tự kích hoạt build/deploy từ nhánh `main`.

## Xác thực và đồng bộ thiết bị

- Tài khoản và dữ liệu người dùng được lưu trên Supabase; không dùng localStorage làm kho dữ liệu chính khi hai biến `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` có mặt trong build.
- Tên đăng nhập mới được ánh xạ thành email nội bộ `<username>@users.example.com`.
- Bản cập nhật tương thích đăng nhập các tài khoản cũ từng dùng `<username>@life-manager.local`.
- Mỗi thiết bị đăng nhập độc lập bằng cùng tài khoản; phiên đăng nhập không được chia sẻ giữa các thiết bị.
- Supabase Auth có log lịch sử về `email_not_confirmed` và giới hạn gửi email. Vì ứng dụng dùng email nội bộ không nhận thư, thiết lập Email Confirmations trong Supabase Auth phải được tắt để luồng đăng ký bằng tên người dùng tự đăng nhập được. Nếu bật xác nhận email, Supabase có thể tạo tài khoản nhưng không trả session cho app.

## Biến môi trường

Biến public dùng trong frontend:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Biến runtime/secret dùng trên Cloudflare:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (chỉ Pages Function, không đưa vào frontend)
- `GROQ_API_KEY`
- `GROQ_MODEL`
- `GROQ_COMPLEX_MODEL`
- `SCHEDULER_SECRET`
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`
- `NOTIFY_USER_BATCH_LIMIT`

Không commit secret vào Git. Giá trị secret phải được quản lý trong Cloudflare Dashboard.

## Tính năng chính

- Công việc: lịch một lần, lặp theo ngày/tuần/khoảng ngày, trạng thái và minh chứng.
- Mục tiêu, cột mốc, động lực và nhật ký hằng ngày.
- Phân tích, báo cáo, dữ liệu cá nhân và tùy chỉnh giao diện.
- Trợ lý AI có xác thực người dùng và kiểm tra kết quả ghi dữ liệu.
- Thông báo trong ứng dụng và Web Push khi đã cấu hình đủ VAPID/Service Role.

## Kiểm tra trước khi phát hành

1. `npm ci`
2. `npm run typecheck`
3. `npm test`
4. `npm run build`
5. Kiểm tra đăng ký/đăng nhập bằng một tài khoản thử nghiệm trên desktop và điện thoại.
6. Kiểm tra dữ liệu task/goal sau khi đăng nhập cùng tài khoản trên thiết bị thứ hai.
7. Kiểm tra Pages Functions và Cron Worker sau khi đã cấu hình đủ secret.

Không dùng tài khoản hoặc dữ liệu thật để thử thao tác xóa dữ liệu.
