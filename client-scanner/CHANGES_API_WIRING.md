# Nhật ký nối API — app Scanner (Soát vé)

## Trước khi chạy

1. `cp .env.example .env` rồi điền `VITE_API_URL` (mặc định `http://localhost:5000`).
2. **Bắt buộc áp cả 2 bản vá backend** đã gửi (`server_patch_customFields_sync.zip`
   từ trước + `server_patch_scanner_security.zip` lần này) — thiếu bản vá
   `sync.service.js`/`sync.controller.js` thì nút đồng bộ offline sẽ lỗi
   404, thiếu bản vá bảo mật thì vẫn chạy được nhưng có lỗ hổng truy cập
   chéo sự kiện.
3. App này mặc định chạy ở cổng **5174** (đã đổi từ `8443` mặc định vì
   `8443` đang được app attendee dùng, và `server/.env` của bạn có sẵn
   `CLIENT_SCANNER_ORIGIN=http://localhost:5174`) — chạy `npm run dev` là
   tự vào đúng cổng, không cần chỉnh gì thêm.
4. Đăng nhập bằng tài khoản mẫu đã có sẵn trong seed: `scanner@demo.com` /
   `123456`. Tài khoản này cần có `assignedEvents` chứa ít nhất 1 event thì
   màn "Chọn sự kiện" mới hiện được gì — script seed hiện có gán sẵn cho
   tài khoản demo.

## Đã nối thật

| Việc | Endpoint |
|---|---|
| Đăng nhập / đăng xuất | `POST /api/auth/login`, `POST /api/auth/logout` |
| Danh sách sự kiện được gán | `GET /api/events/:id` (gọi cho từng id trong `assignedEvents`) |
| Quét QR | `POST /api/checkin/scan` |
| Check-in thủ công | `POST /api/checkin/manual` |
| Tìm người tham dự (check-in thủ công) | `GET /api/attendees?eventId=&search=` |
| Lịch sử quét gần đây | `GET /api/checkin/logs?eventId=` |
| Đồng bộ hàng đợi offline | `POST /api/checkin/sync` |

## Thay đổi kiến trúc đáng chú ý

- **`src/models/mockData.ts` → `src/models/api.ts`**: giữ nguyên chữ ký mọi
  hàm export, nên 4 file trong `src/controllers/` và toàn bộ `src/views/`
  KHÔNG cần sửa gì — đúng lợi ích kiến trúc model/controller/view đã yêu
  cầu Figma Make dựng từ đầu.
- **Hàng đợi offline dùng `localStorage`**, không dùng IndexedDB/Dexie như
  docx gốc đề cập — quyết định giảm phạm vi có chủ đích (đủ dùng cho vài
  nghìn lượt quét/sự kiện, không cần thêm thư viện). Khi quét lúc mất
  mạng, hệ thống báo "thành công" lạc quan ngay cho nhân viên (không thể
  xác thực chữ ký QR khi offline), rồi xác thực thật khi đồng bộ.
- **Bỏ qua đăng nhập (`DEV_SKIP_LOGIN`) đã tắt** — vì `getEvents()` cần
  biết `assignedEvents` từ tài khoản đăng nhập thật, bỏ qua đăng nhập sẽ
  luôn ra danh sách sự kiện rỗng.
- Mở rộng thêm 2 kết quả quét thật từ backend mà bản mock chưa có:
  `wrong_geo` (sai vị trí check-in) và `revoked` (vé bị thu hồi) — đã thêm
  màu/icon/label riêng ở màn hình quét, dải lịch sử, và trang chi tiết
  đồng bộ.

## Khoảng trống còn lại (chưa làm)

- **`gateStats` (breakdown check-in theo từng cổng) luôn trống** — backend
  hiện chỉ lưu 2 tổng số chung (`totalRegistered`, `totalCheckedIn`) ở
  Event, không có sẵn breakdown theo cổng. `StatsScreen` đã tự ẩn phần này
  khi thiếu dữ liệu nên không lỗi, chỉ là thiếu tính năng. Muốn có thật
  cần 1 endpoint tổng hợp riêng ở backend (đếm `CheckInLog` theo `gate`).
- **Chưa hỗ trợ 2FA** — chỉ `super_admin` mới bị bắt buộc 2FA theo backend
  nên tài khoản `scanner_staff` không gặp vấn đề, nhưng nếu ai đó dùng
  nhầm tài khoản admin để đăng nhập vào app này sẽ thấy lỗi rõ ràng thay
  vì app bị treo.
- **Âm thanh khi quét** (docx yêu cầu phản hồi bằng âm thanh) — công tắc
  bật/tắt đã có ở màn Cài đặt nhưng chưa phát âm thanh thật, chưa nằm
  trong phạm vi đợt nối API này.
