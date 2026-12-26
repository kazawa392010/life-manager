# Hành Trình — Personal Life Manager

Ứng dụng quản lý công việc, thời gian, mục tiêu, động lực và kỷ luật cá nhân.
Không phải một to-do list thông thường — mục tiêu là giúp bạn hiểu rõ mình đã
làm được gì, đang trì hoãn điều gì, và cần làm gì tiếp theo.

> **Trạng thái hiện tại: Phase 1 + 2 + 3 + 4 — hoạt động được.** Quản lý công
> việc/mục tiêu/động lực, trợ lý AI (Groq), thông báo đẩy + chế độ thức dậy,
> và (Phase 4) ảnh nền tùy chỉnh, lưu snapshot báo cáo phân tích, nén ảnh phía
> client, badge đồng bộ chi tiết, xuất/xóa dữ liệu cá nhân. Xem
> [`PROJECT_STATUS.md`](./PROJECT_STATUS.md) để biết chính xác cái gì đã xong,
> cái gì chưa, và [`REQUIREMENTS_CHECKLIST.md`](./REQUIREMENTS_CHECKLIST.md)
> để đối chiếu từng yêu cầu trong đặc tả gốc.

## Chạy thử ngay (chế độ demo, không cần cấu hình gì)

```bash
npm install
npm run dev
```

Mở trình duyệt tại địa chỉ Vite in ra (mặc định `http://localhost:5173`).
Không cần Supabase — ứng dụng tự chạy ở **chế độ demo cục bộ**: dữ liệu được
lưu trong `localStorage` của trình duyệt. Bạn sẽ thấy một banner vàng nhắc
điều này ở đầu ứng dụng. Đây là cách nhanh nhất để xem toàn bộ tính năng
Phase 1 hoạt động thật (không phải ảnh chụp giao diện).

## Công nghệ

- **Frontend:** React 18 + TypeScript + Vite, React Router, Tailwind CSS,
  Lucide Icons, PWA (vite-plugin-pwa).
- **Backend (khi kết nối thật):** Supabase (Postgres + Auth + Storage + RLS),
  Netlify Functions (trợ lý AI, thông báo đã lên lịch — đã gọi thật, không
  còn là stub).
- **AI:** Groq API (`netlify/functions/ai-assistant.ts`), có rate limiting
  best-effort theo IP/user (Phase 4).
- **Thông báo:** Web Push thật qua `netlify/functions/notify-scheduled.ts`,
  chạy định kỳ với phân trang theo cursor để không bỏ sót người dùng khi số
  lượng vượt quá một batch (Phase 4).
- **Test:** Vitest (156+ unit test cho logic lõi — xem `tests/`).

## Cấu trúc dự án

```
src/
  components/   UI dùng chung (layout, modal, badge, progress bar)
  features/     Logic + UI theo tính năng (tasks, goals, motivation, checkin, analytics)
  pages/        Một file mỗi route
  lib/          Logic thuần, không phụ thuộc React: recurrence engine, date
                helpers, analytics, data client (local + Supabase)
  context/      AppContext (auth, preferences, data client instance)
  types/        Toàn bộ kiểu dữ liệu dùng chung

netlify/functions/  AI assistant (gọi Groq thật) và thông báo đã lên lịch (Web Push thật)
supabase/
  migrations/   Toàn bộ schema SQL
  policies/     RLS + storage policies
tests/          Unit test (Vitest)
```

## Kết nối Supabase thật (bật tài khoản, lưu trữ thật, đa thiết bị)

Xem hướng dẫn đầy đủ tại [`DEPLOYMENT.md`](./DEPLOYMENT.md). Tóm tắt: tạo
project Supabase → chạy `supabase/migrations/0001_init.sql` rồi
`supabase/policies/rls.sql` và `supabase/policies/storage.sql` → điền
`VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` vào `.env.local`. Ứng
dụng sẽ **tự động** chuyển từ chế độ demo sang Supabase khi hai biến này tồn
tại lúc build — không cần sửa code.

## Lệnh có sẵn

| Lệnh | Mục đích |
|---|---|
| `npm run dev` | Chạy dev server |
| `npm run build` | Typecheck + build production vào `dist/` |
| `npm run typecheck` | Chỉ kiểm tra kiểu, không build |
| `npm run lint` | ESLint |
| `npm run test` | Chạy toàn bộ unit test (Vitest) |
| `npm run preview` | Xem thử bản build production |

## Giấy phép dữ liệu người dùng

Ảnh minh chứng và ảnh động lực ở chế độ demo chỉ tồn tại trong bộ nhớ tab
trình duyệt hiện tại (mất khi tải lại trang) — xem ghi chú trong
`src/lib/dataClient/localStore.ts`. Khi kết nối Supabase, ảnh được lưu trong
private Storage bucket với signed URL, không public.
