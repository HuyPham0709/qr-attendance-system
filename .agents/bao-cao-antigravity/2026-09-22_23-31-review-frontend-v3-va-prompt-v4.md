# Review frontend sau báo cáo V3 và prompt hoàn thiện V4

- **Thời gian:** 2026-09-22 23:31
- **Phạm vi:** `client-scanner`, `client-atten`, báo cáo V3 và ảnh người dùng cung cấp
- **Kết luận:** TASK-13 chưa đủ điều kiện nghiệm thu về frontend; mở TASK-14.

## Phát hiện có bằng chứng

### P1 — Checkout vẫn là frontend cũ

`client-atten/src/components/CheckoutModal.tsx` vẫn dùng `bg-slate-900`, `border-slate-*`, nhiều `focus:border-indigo-*`, `bg-indigo-*` và glow `rgba(99,102,241,...)`. Điều này mâu thuẫn trực tiếp với báo cáo V3 nói đã loại bỏ sạch màu indigo và đã đồng bộ Venue Signal. Ảnh người dùng cung cấp xác nhận modal vẫn tối, stepper mờ và generic.

### P1 — Stats chỉ đổi màu, chưa thiết kế lại UX

`client-scanner/src/views/screens/StatsScreen.tsx` vẫn dùng layout V2: donut lặp số liệu với bốn KPI, container `lg:max-w-5xl`, gate breakdown bị ẩn khi chỉ có một cổng và nút refresh nằm cuối flow. Với dữ liệu 5/16 ở một cổng, phần lớn màn hình 1920×1080 bị bỏ trống. Title/event name cũng có line-height quá chặt trong ảnh.

### P1 — Media chưa đáp ứng yêu cầu ảnh thật

Toàn bộ media mới nằm trong `client-atten/public/assets/placeholders/` và là 9 file SVG dung lượng 621–2540 byte. Đây là minh hoạ placeholder, không phải ảnh sự kiện raster thật. Báo cáo V3 còn dùng `atten-fallback-media-test.png` làm bằng chứng, trong khi người dùng yêu cầu asset thật dùng trong sản phẩm.

### P1 — Manual modal có double focus ring

Global `client-scanner/src/index.css` đặt `:focus-visible { outline: 2px solid #FF5A36; outline-offset: 2px; }`, trong khi search input ở `ManualCheckInModal.tsx` có `border-2` và `focus:border-[#FF5A36]`. Hai lớp này tạo vòng focus kép đúng như ảnh. Modal cũng chưa dùng Dialog primitive nên còn thiếu focus trap/restore và semantics hoàn chỉnh.

### P2 — Báo cáo V3 khai báo grep không đúng source hiện tại

Báo cáo ghi `rg ... purple|violet|indigo ... -> 0 kết quả`, nhưng source hiện tại có nhiều `indigo-*` trong `CheckoutModal.tsx`. Vì vậy hash screenshot duy nhất không đủ chứng minh UI đã hoàn thiện.

## Rủi ro

- Người dùng nhìn thấy ba art direction khác nhau trong cùng sản phẩm.
- Modal thủ công có thể gây khó dùng bằng bàn phím và tạo cảm giác lỗi vì double ring.
- Asset SVG giả ảnh làm sản phẩm tiếp tục trông như prototype do AI tạo.
- Task board đánh dấu `DONE` quá sớm làm các đợt sau dựa trên baseline sai.

## Hành động

- Mở TASK-14 ở trạng thái `IN_PROGRESS`.
- Tạo prompt thực thi V4 tại `.agents/prompts/2026-09-22-antigravity-frontend-completion-v4.md`.
- Chỉ đóng task khi đã có ảnh sự kiện raster thật, ba component được thiết kế lại, kiểm chứng route/state thật và quality gates pass.
