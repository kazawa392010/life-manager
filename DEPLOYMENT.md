# Hướng dẫn triển khai — Hành Trình (Life Manager)

Hướng dẫn này giả định bạn đã tải và giải nén `life-manager.zip`. Làm theo
thứ tự dưới đây.

## 1. Tải ZIP và giải nén

```bash
unzip life-manager.zip
cd life-manager
npm install
```

## 2. Chạy thử ở chế độ demo (tùy chọn nhưng khuyến khích)

```bash
npm run dev
```

Xác nhận toàn bộ tính năng Phase 1 hoạt động (thêm công việc, hoàn thành,
tạo mục tiêu, vision board, tổng kết cuối ngày...) trước khi cấu hình backend
thật — chế độ demo không cần bất kỳ tài khoản nào.

Lưu ý: trang **Trợ lý AI** (`/assistant`, Phase 2) sẽ hiện trong menu và
chat UI hoạt động bình thường, nhưng gọi backend sẽ báo lỗi kết nối khi chạy
`npm run dev` thuần (Vite không chạy Netlify Functions) — dùng `netlify dev`
thay vào đó nếu muốn thử AI cục bộ với `GROQ_API_KEY` thật (xem bước 7).

## 3. Đưa dự án lên GitHub

```bash
git init
git add .
git commit -m "Initial commit: Hành Trình Phase 1 MVP"
git branch -M main
git remote add origin <URL_repo_GitHub_của_bạn>
git push -u origin main
```

## 4. Tạo Supabase project

1. Vào https://supabase.com/dashboard → **New project**.
2. Ghi lại **Project URL** và **anon public key** (Project Settings → API) —
   bạn sẽ cần chúng ở bước 9.

## 5. Chạy SQL migrations

Trong Supabase Dashboard → **SQL Editor**, chạy lần lượt (đúng thứ tự):

1. `supabase/migrations/0001_init.sql` — tạo toàn bộ bảng + hàm
   `ensure_task_occurrences` (bao gồm `scheduler_state`, bảng nội bộ của
   `notify-scheduled.ts` cho phân trang theo cursor — Phase 4).
2. `supabase/policies/rls.sql` — bật Row Level Security cho mọi bảng.
3. `supabase/policies/storage.sql` — tạo 3 bucket private + policy.

> **Lưu ý trung thực:** các file SQL này được viết cẩn thận theo schema và
> API Supabase hiện hành, nhưng **chưa được chạy thử trên một project
> Supabase thật** trong môi trường tạo ra chúng (không có project/khóa thật ở
> đó). Hãy chạy trên một project thử nghiệm trước, kiểm tra từng bước thành
> công (không có lỗi đỏ trong SQL Editor) trước khi dùng cho dữ liệu thật.

## 6. Tạo Storage buckets

Bước 5.3 đã tạo 3 bucket (`task-evidence`, `motivation-images`,
`custom-backgrounds` — bucket thứ ba phục vụ ảnh nền tùy chỉnh, Phase 4) qua
SQL. Vào **Storage** trong Dashboard để xác nhận cả ba đều hiển thị và đều ở
trạng thái **Private** (không bật "Public bucket").

## 7. Cấu hình Groq API (Phase 2 — AI assistant, đã triển khai)

Bản này **đã gọi Groq thật** (`netlify/functions/ai-assistant.ts`). Không có
`GROQ_API_KEY` thì trang Trợ lý AI vẫn hiện bình thường nhưng mọi tin nhắn sẽ
nhận lỗi rõ ràng ("chưa cấu hình") thay vì giả vờ hoạt động — ứng dụng vẫn
dùng tốt ở mọi tính năng khác mà không cần bước này.

1. Tạo API key tại https://console.groq.com.
2. Tra cứu model hiện hành tại https://console.groq.com/docs/models — đừng
   dùng tên model cũ đã ngừng hỗ trợ (danh sách mặc định trong code đã được
   xác nhận vào 19/12/2026, nhưng Groq đổi lineup thường xuyên — xem
   `netlify/functions/README.md`).
3. Lưu key vào biến môi trường Netlify `GROQ_API_KEY`, và tên model vào
   `GROQ_MODEL` / `GROQ_FALLBACK_MODEL` nếu muốn ghi đè mặc định (bước 9).
4. Nếu đã cấu hình Supabase thật (bước 4-5), cũng đặt `SUPABASE_URL` +
   `SUPABASE_SERVICE_ROLE_KEY` cho **function** (khác với `VITE_SUPABASE_URL`
   ở bước 9) — khi đó function sẽ bắt buộc xác thực JWT trước khi gọi Groq,
   tránh người lạ dùng ké quota của bạn.

## 8. Tạo VAPID keys (dành cho Phase 3 — Web Push)

Phase 1 chưa gửi push notification thật. Nếu muốn chuẩn bị trước:

```bash
npx web-push generate-vapid-keys
```

Lưu `publicKey`/`privateKey` để điền ở bước 9.

## 9. Cấu hình Environment Variables trên Netlify

Vào site Netlify của bạn → **Site settings → Environment variables**, thêm
(tham khảo `.env.example` để biết mô tả từng biến):

**Frontend (bắt buộc để tắt chế độ demo):**
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

**Backend only (không bắt buộc để chạy ứng dụng, nhưng cần để các tính năng tương ứng hoạt động thật):**
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — bật xác thực JWT cho AI assistant (Phase 2)
- `GROQ_API_KEY` (bắt buộc để Trợ lý AI hoạt động), `GROQ_MODEL`, `GROQ_FALLBACK_MODEL` (tùy chọn)
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — dành cho Phase 3 (thông báo đẩy)
- `NOTIFY_USER_BATCH_LIMIT` (tùy chọn, mặc định 200) — số `user_preferences`
  mà mỗi lần chạy `notify-scheduled.ts` xử lý; không cần đổi trừ khi số
  người dùng thực tế vượt xa mức này (xem phân trang cursor, Phase 4)

⚠️ Không bao giờ đặt `SUPABASE_SERVICE_ROLE_KEY` hay `GROQ_API_KEY` vào biến
có tiền tố `VITE_` — mọi biến `VITE_*` bị lộ ra trình duyệt.

## 10. Kết nối GitHub với Netlify

1. Netlify Dashboard → **Add new site → Import an existing project**.
2. Chọn repo GitHub vừa tạo ở bước 3.
3. Build command và Publish directory đã được khai báo sẵn trong
   `netlify.toml` (`npm run build` → `dist`) — Netlify sẽ tự nhận.

## 11. Deploy

Nhấn **Deploy site**. Theo dõi build log; nếu build lỗi, lỗi sẽ hiển thị rõ
ràng (không có bước nào trong `npm run build` nuốt lỗi âm thầm).

## 12. Kiểm tra ứng dụng

- Mở site đã deploy → banner "chế độ demo" phải **biến mất** (chứng tỏ biến
  `VITE_SUPABASE_*` đã được nhận).
- Đăng ký tài khoản thật qua form Đăng ký.
- Tạo một công việc, xác nhận hoàn thành kèm ảnh minh chứng → refresh trang,
  xác nhận dữ liệu còn (chứng tỏ đã lưu Supabase thật, không phải demo).
- Trong Supabase Dashboard → **Table Editor**, xác nhận dữ liệu xuất hiện
  đúng trong bảng tương ứng.
- Khi dùng Supabase CLI, `supabase/config.toml` đã tắt xác nhận email cho tài
  khoản đăng ký. Nếu quản lý dự án từ Dashboard, vào **Authentication → Providers
  → Email** và tắt **Confirm email**.
- Nếu đã cấu hình `GROQ_API_KEY`: vào **Trợ lý AI**, gửi một tin nhắn bất kỳ,
  xác nhận có trả lời (không phải lỗi 501 "chưa cấu hình"). Thử một gợi ý
  nhanh ("Lập lịch hôm nay") → xác nhận các action đề xuất hiện ra và chỉ
  được ghi vào dữ liệu thật sau khi bấm "Áp dụng".

## Sự cố thường gặp

| Triệu chứng | Nguyên nhân khả dĩ |
|---|---|
| Vẫn thấy banner "chế độ demo" sau khi deploy | Biến `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` chưa được set đúng, hoặc chưa trigger deploy lại sau khi thêm biến |
| Lỗi "RPC ensure_task_occurrences" | Chưa chạy `0001_init.sql`, hoặc chạy chưa hết (kiểm tra SQL Editor có báo lỗi giữa chừng không) |
| Tải ảnh thất bại | Bucket chưa tạo (bước 6), hoặc RLS storage policy chưa áp dụng (bước 5.3) |
| Đăng nhập báo lỗi "Tên đăng nhập hoặc mật khẩu không đúng" dù chắc chắn đúng | Kiểm tra tên đăng nhập đã được đăng ký và mật khẩu chính xác |
