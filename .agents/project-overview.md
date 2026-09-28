# Tổng quan Dự án Hệ thống Điểm danh & Soát vé QR (QR Attendance System)

## 1. Bản đồ Kiến trúc Tổng thể

Hệ thống gồm 4 thành phần tách biệt: 1 Backend Server Node.js/Express và 3 ứng dụng Client React 19 + Tailwind CSS v4.

```text
                                  ┌───────────────────────────────┐
                                  │   MongoDB Database (:27017)   │
                                  └───────────────┬───────────────┘
                                                  │
                                  ┌───────────────▼───────────────┐
                                  │     Backend Express Server    │
                                  │           Port: 5000          │
                                  │  - Auth (JWT in HttpOnly)     │
                                  │  - QR Engine (AES-256-GCM)    │
                                  │  - Socket.io (Realtime sync)  │
                                  │  - Offline Sync Queue         │
                                  └───────┬───────┬───────┬───────┘
                                          │       │       │
             ┌────────────────────────────┘       │       └────────────────────────────┐
             │                                    │                                    │
┌────────────▼──────────────┐       ┌─────────────▼─────────────┐        ┌─────────────▼─────────────┐
│    Client Admin (Web)     │       │   Client Scanner (PWA)    │        │   Client Attendee (Web)   │
│        Port: 5173         │       │        Port: 5174         │        │        Port: 8443         │
│  - Quản lý Sự kiện & Vé   │       │  - Soát vé trực tiếp cổng │        │  - Duyệt danh sách Event  │
│  - Quản lý Người tham dự  │       │  - Quét QR camera & thủ công│       │  - Đặt vé / Đăng ký       │
│  - Import/Export Excel    │       │  - Hàng đợi Offline Sync  │        │  - Nhận thẻ vé điện tử QR │
│  - Dashboard & Báo cáo    │       │  - Thống kê vào cổng      │        │  - Tra cứu vé bằng Email  │
└───────────────────────────┘       └───────────────────────────┘        └───────────────────────────┘
```

---

## 2. Thông số Môi trường & Lệnh Chạy (Đã xác minh)

| Thành phần | Cổng mặc định | Biến môi trường (.env) | Lệnh chạy Dev | Lệnh Build | Lệnh Test |
|---|---|---|---|---|---|
| **Server** | `5000` | `PORT=5000`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_ADMIN_ORIGIN=http://localhost:5173`, `CLIENT_SCANNER_ORIGIN=http://localhost:5174`, `CLIENT_ATTENDEE_ORIGIN=http://localhost:8443` | `npm run dev` | N/A (Node.js) | `npm test` |
| **Client Admin** | `5173` | `VITE_API_URL=http://localhost:5000` | `npm run dev` | `npm run build` | `npx tsc --noEmit` |
| **Client Scanner** | `5174` | `VITE_API_URL=http://localhost:5000` | `npm run dev` | `npm run build` | `npx tsc --noEmit` |
| **Client Attendee** | `8443` | `VITE_API_URL=http://localhost:5000` | `npm run dev` | `npm run build` | `npx tsc --noEmit` |

> [!NOTE]
> Tài liệu scaffold cũ của Figma Make (`AGENTS.md`) có ghi "A Vite dev server is already running on $PORT (8443)". Thông tin này chỉ đúng khi chạy trên môi trường sandbox của Figma. Tại môi trường máy local/devcontainer, cần chạy dev server bằng `npm run dev` theo các cổng tương ứng trên.

---

## 3. Xác thực & Phân quyền (Auth & RBAC)

### 3.1 Cơ chế Xác thực
- **Cặp Token:**
  - `accessToken`: Ký bằng `JWT_ACCESS_SECRET`, thời hạn 15 phút, lưu trong HttpOnly Cookie `accessToken`.
  - `refreshToken`: Ký bằng `JWT_REFRESH_SECRET`, thời hạn 7 ngày, lưu trong HttpOnly Cookie `refreshToken` và lưu vết trong MongoDB `RefreshToken.model.js`.
- **Bảo mật Cookie & CORS:**
  - Yêu cầu `credentials: true` và `origin` khớp chính xác với whitelist client.
  - Phía trình duyệt không đọc/ghi trực tiếp được cookie; trạng thái hiển thị UI được lưu tạm ở `sessionStorage` để khôi phục khi F5.

### 3.2 Phân quyền Người dùng (RBAC)
- **`super_admin`:** Toàn quyền hệ thống, quản lý tài khoản, bắt buộc bật 2FA (TOTP).
- **`organizer`:** Ban tổ chức sự kiện, quản trị các sự kiện thuộc tổ chức của mình, cấu hình cổng, loại vé, import danh sách người tham dự.
- **`scanner_staff`:** Nhân viên soát vé, chỉ có quyền truy cập các sự kiện nằm trong mảng `assignedEvents`, quét mã QR, soát vé thủ công và đồng bộ hàng đợi.
- **`attendee`:** Khán giả tham dự, đăng ký vé qua cổng công khai, nhận mã QR cá nhân.

---

## 4. Cơ chế Mã QR & Soát vé (QR Engine & Check-in)

### 4.1 Cấu trúc Token QR
- **Mã hoá đa tầng:**
  - Lớp 1 (Routing): Mã hóa đối xứng **AES-256-GCM** chứa `attendeeId` và `eventId`.
  - Lớp 2 (Chữ ký Xác thực): Ký **HMAC-SHA256** bằng `qrSecret` riêng biệt của từng người tham dự.
  - Chống quay vòng / Cấp lại (Revocation): Kiểm tra `qrVersion`; khi cấp lại vé, server tăng `qrVersion` lên khiến các vé cũ lập tức bị từ chối (`revoked`).
  - Vé xoay vòng (Rotating QR): Hỗ trợ trường `exp` với chu kỳ thay đổi (mặc định 60 giây).

### 4.2 Kiểm soát Vị trí (Geo-Fencing)
- Sự kiện có thể cấu hình `requireGeoFence: true` kèm toạ độ trung tâm (`location.geo`) và bán kính cho phép (`geoFenceRadiusMeters`).
- Khi quét, client gửi toạ độ thiết bị; backend tính khoảng cách theo công thức Haversine. Nếu vượt bán kính, vé bị từ chối với kết quả `wrong_geo`.

### 4.3 Đồng bộ Ngoại tuyến (Offline-First Sync Queue)
- **Tại Client Scanner:**
  - Khi mất mạng (`!navigator.onLine`), các lượt quét được ghi nhận vào hàng đợi local kèm `token`, `gate`, `eventId`, và `clientTimestamp`.
  - Phân biệt rõ ràng trạng thái `offline_pending` (đã lưu bộ nhớ tạm) với `success` (đã được server ghi nhận).
- **Tại Backend Server:**
  - Endpoint: `POST /api/checkin/sync`.
  - Batch được ghi nhận vào `SyncQueue.model.js` với trạng thái `pending`.
  - `sync.service.js` duyệt tuần tự theo thứ tự thời gian quét thật (`clientTimestamp`), áp dụng atomic update (`findOneAndUpdate` với điều kiện kiểm tra đã check-in hay chưa), ghi `CheckInLog`, tăng biến đếm `Event.stats.totalCheckedIn` và phát sự kiện realtime `checkin:new` qua Socket.io.

---

## 5. Danh mục Endpoints Đã Nối Thật

| Module | Endpoint | Method | Trạng thái |
|---|---|---|---|
| **Auth** | `/api/auth/login` | POST | Đã nối thật (hỗ trợ 2FA) |
| **Auth** | `/api/auth/logout` | POST | Đã nối thật |
| **Auth** | `/api/auth/me` | GET | Đã nối thật |
| **Events** | `/api/events` | GET, POST | Đã nối thật |
| **Events** | `/api/events/:id` | GET, PUT, DELETE | Đã nối thật |
| **Tickets** | `/api/ticket-types` | GET, POST | Đã nối thật |
| **Attendees**| `/api/attendees` | GET, POST | Đã nối thật (kèm tìm kiếm, phân trang) |
| **Attendees**| `/api/attendees/register` | POST | Đã nối thật (cho khách đặt vé) |
| **Attendees**| `/api/attendees/lookup` | GET | Đã nối thật (tra cứu vé theo email) |
| **Check-in** | `/api/checkin/scan` | POST | Đã nối thật (quét online) |
| **Check-in** | `/api/checkin/manual` | POST | Đã nối thật (soát thủ công) |
| **Check-in** | `/api/checkin/sync` | POST | Đã nối thật (xử lý batch offline) |
| **Check-in** | `/api/checkin/logs` | GET | Đã nối thật (lịch sử soát vé) |
| **Dashboard**| `/api/dashboard/stats` | GET | Đã nối thật |
