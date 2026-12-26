# Hành Trình — Personal Life Manager

Ứng dụng quản lý công việc, thời gian, mục tiêu, động lực và kỷ luật cá nhân.

## Công nghệ

- Frontend: React 18, TypeScript, Vite, Tailwind CSS và PWA.
- Backend dữ liệu: Supabase Postgres, Auth, Storage và RLS.
- Hosting + API: Cloudflare Pages và Pages Functions.
- AI: Groq API, chạy phía server trong `functions/api/ai-assistant.ts`.
- Thông báo đẩy theo lịch: Cloudflare Cron Worker gọi Pages Function
  `/api/notify-scheduled`; dữ liệu và subscriptions vẫn nằm trong Supabase.
- Test: Vitest.

## Chạy local

```bash
npm install
npm run dev
```

Để thử Pages Functions và các binding server ở local, dùng Wrangler Pages dev
với build output `dist`. Không đưa bất kỳ API secret nào vào biến `VITE_*`.

## Deploy Cloudflare

Repo được kết nối với Cloudflare Pages project `life-manager`:
- Build command: `npm run build`
- Output directory: `dist`
- Functions directory: `functions/`

Thiết lập các biến server trong Cloudflare Pages → Settings → Variables and
Secrets:
- `GROQ_API_KEY` (Secret, bắt buộc cho AI)
- `GROQ_MODEL` = `openai/gpt-oss-20b`
- `GROQ_COMPLEX_MODEL` = `openai/gpt-oss-120b`
- `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` (Secret; chỉ cần cho
  bộ gửi Web Push định kỳ)
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (Secret), `VAPID_SUBJECT`
- `SCHEDULER_SECRET` (Secret; giống secret của Cron Worker)

Giữ `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` cho frontend.
Không commit key hoặc đưa service-role/Groq/VAPID private key vào client.

## Cấu trúc

```
functions/api/       Cloudflare Pages API routes
src/                 React app, logic và data clients
supabase/            SQL migrations và RLS policies
tests/               Vitest
cloudflare/           Cron Worker source
```
