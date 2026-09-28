# Review Visual Redesign V2 — lỗi UI bên trong

- **Thời gian:** 2026-09-22 19:08 (GMT+7)
- **Người thực hiện:** OpenAI Codex
- **Phạm vi:** Báo cáo V2, ảnh người dùng, source Attendee Event Detail, Scanner sau đăng nhập, dependency và screenshot nghiệm thu.

## Kết luận

Màn đăng nhập và một phần shell đã được đổi sang Venue Signal, nhưng các màn bên trong chưa được migration đồng bộ. TASK-13 cần mở lại. Hai client vẫn typecheck/build thành công; đây là lỗi giao diện, asset routing, tính nhất quán design system và chất lượng nghiệm thu.

## Phát hiện chính

1. Event Detail còn theme cũ với indigo/violet/gradient/slate dark đặt trong app mới nền canvas sáng; gây tương phản kém và giao diện chắp vá.
2. Seed trả `/assets/placeholders/*.svg` nhưng không có thư mục/asset tương ứng. Request qua Vite nhận `text/html`, khiến banner không decode được và browser hiện alt text.
3. Bottom CTA của Event Detail dùng `fixed` trên desktop, che nội dung và lặp với CTA phía trên.
4. Scanner bên trong còn VibeTicket, purple gradient/glow, SVG viết tay và demo controls lớn; chưa theo Venue Signal dù login đã đổi.
5. Dialog “Dọn dẹp bản ghi đã gửi” hiện chỉ gọi refresh queue, không thực hiện đúng hành động mà nhãn mô tả.
6. Font vẫn tải runtime từ Google Fonts, trái yêu cầu self-host của V2.
7. Ảnh nghiệm thu không hợp lệ: Home/Lookup Attendee có hash giống nhau; Login/Console/Sync Scanner có hash giống nhau.
8. Báo cáo ghi sai version dependency và số liệu bundle so với `package.json`/build hiện tại.

## Kiểm chứng

- `client-atten`: typecheck và build PASS; main JS thực tế khoảng 429.17 kB.
- `client-scanner`: typecheck và build PASS; main JS khoảng 397.35 kB, ZXing chunk khoảng 477.54 kB.
- API event xác nhận banner seed là `/assets/placeholders/workshop-banner.svg`.
- Asset không tồn tại ở frontend/backend; request `:8443/assets/...` trả HTML SPA fallback.

## Bàn giao

- Prompt sửa V3: `.agents/prompts/2026-09-22-antigravity-inner-ui-bugfix-v3.md`.
- TASK-13 được mở lại ở trạng thái `BACKLOG`, chờ Antigravity chuyển sang `IN_PROGRESS` khi bắt đầu.
