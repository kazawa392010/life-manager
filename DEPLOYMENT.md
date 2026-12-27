# Triển khai Life Manager trên Cloudflare

## 1. Supabase

Giữ Supabase làm database, Auth và Storage. Chạy các migration/policy trong
`supabase/migrations` và `supabase/policies` nếu project chưa có schema.

## 2. Cloudflare Pages

Cloudflare Pages project:
- Repository: `kazawa392010/life-manager`
- Production branch: `main`
- Build command: `npm run build`
- Output directory: `dist`
- API routes: `functions/api/*`
- Compatibility flag: `nodejs_compat` (dùng cho thư viện Web Push chạy ở
  Pages Functions).

Khi push lên `main`, Cloudflare Pages tự build và deploy. Toàn bộ frontend
và API của ứng dụng chạy trên hạ tầng Cloudflare.

## 3. Environment variables

Hai giá trị public `VITE_SUPABASE_URL` và
`VITE_SUPABASE_PUBLISHABLE_KEY` đã được đặt trong `.env.production` (build
frontend) và `wrangler.toml` (Pages Functions runtime). Chúng không phải
secret. Các secret phía server phải được tạo trong Cloudflare Dashboard →
Workers & Pages → `life-manager` → Settings → Variables and Secrets:

| Variable | Loại | Dùng cho |
|---|---|---|
| `VITE_SUPABASE_URL` | Plain text | Frontend Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Plain text | Frontend Supabase |
| `GROQ_API_KEY` | Secret | Groq API |
| `GROQ_MODEL` | Plain text | Mặc định `openai/gpt-oss-20b` |
| `GROQ_COMPLEX_MODEL` | Plain text | Mặc định `openai/gpt-oss-120b` |
| `SUPABASE_URL` | Plain text | Worker gửi Web Push |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Worker gửi Web Push |
| `VAPID_PUBLIC_KEY` | Plain text | Web Push |
| `VAPID_PRIVATE_KEY` | Secret | Web Push |
| `VAPID_SUBJECT` | Plain text | Ví dụ `mailto:you@example.com` |
| `SCHEDULER_SECRET` | Secret | Xác thực Cron Worker với Pages Function |

Không đặt Groq key, service-role key hoặc VAPID private key trong biến `VITE_*`.
Không dán các secret vào GitHub hay mã nguồn.

## 4. Groq AI

Tạo Groq API key trong tài khoản Groq và lưu trực tiếp thành secret
`GROQ_API_KEY` trên Cloudflare Pages. Không cần sửa code để chọn model:
20B xử lý chat và thao tác dữ liệu; 120B chỉ dành cho phân tích phức tạp
dạng chỉ đọc.

## 5. Web Push định kỳ

Pages Function `/api/notify-scheduled` được gọi bởi Worker
`life-manager-notify-cron` theo lịch mỗi 15 phút. Để bật gửi push cần thêm
`SUPABASE_SERVICE_ROLE_KEY` và bộ VAPID keys. Tạo cặp VAPID bằng
`npx web-push generate-vapid-keys`, sau đó lưu private key dưới dạng Secret.
Nếu chưa thêm đủ các biến này, thông báo trong app vẫn hoạt động khi app mở,
nhưng push nền theo lịch chưa chạy.

## 6. Kiểm tra sau deploy

1. Mở URL Cloudflare Pages và xác nhận banner demo biến mất khi đã cấu hình
   Supabase.
2. Đăng nhập và tạo thử một task; refresh trang để xác nhận dữ liệu còn.
3. Gửi tin nhắn cho Trợ lý AI sau khi thêm `GROQ_API_KEY`.
4. Nếu bật Web Push, cho phép thông báo trên trình duyệt và kiểm tra
   subscriptions trong Supabase.
