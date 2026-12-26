# Trợ lý AI

Backend: Cloudflare Pages Function `functions/api/ai-assistant.ts`, gọi Groq bằng secret `GROQ_API_KEY`.

## Luồng hoạt động

- `useAssistant.ts` tạo context rút gọn từ dữ liệu người dùng đã tải qua `DataClient`, gửi tới `/api/ai-assistant`, xác thực lại action nhận về và tự động thực thi action hợp lệ.
- Mọi thao tác ghi vẫn đi qua các phương thức `DataClient` hiện có thông qua `useTaskBoard` và `useGoals`; AI không được phép ghi SQL trực tiếp.
- Mỗi action được ghi vào `activity_logs` với nguồn `ai`. Kết quả thành công hoặc lỗi hiển thị ngay trong khung chat.
- Backend chỉ cho phép action ghi dữ liệu khi tin nhắn có ý định thay đổi rõ ràng. Trò chuyện thông thường và câu phủ định không được phép tạo thao tác ghi.
- `ActionCard.tsx` hiển thị trạng thái tự thực hiện, không còn nút phê duyệt thủ công.

## Action hiện được hỗ trợ

`create_task`, `update_task`, `reschedule_task`, `create_goal`, `update_goal`, `create_milestone`, `create_schedule`, `generate_report`, `review_productivity`.

Mỗi lượt tối đa 5 action; mỗi action `create_schedule` tối đa 5 công việc. Các tính năng chưa có trong allowlist, gồm xóa dữ liệu, check-in, cài đặt tài khoản, hồ sơ động lực, thông báo và bằng chứng công việc, chưa được AI tự thao tác.

## Kiểm soát và kiểm thử

- `src/lib/ai/actions.ts` là allowlist và bộ kiểm tra cấu trúc duy nhất; backend và frontend cùng dùng.
- `src/lib/ai/context.ts` giới hạn dữ liệu ngữ cảnh gửi tới mô hình.
- `src/lib/ai/prompt.ts` hướng dẫn phản hồi JSON, tiếng Việt và giới hạn action.
- `src/lib/ai/applyActions.ts` chuyển payload đã xác thực thành input phù hợp với DataClient.
- `tests/aiAssistantFunction.test.ts`, `tests/aiActions.test.ts`, `tests/aiApplyActions.test.ts` kiểm tra định tuyến model, xác thực, giới hạn và payload. Build production không tự chạy Vitest.
