# Lịch sử Dọn dẹp & Kiến trúc Hệ thống (Cập nhật 2026-09-22)

Tài liệu này lưu vết các quyết định tái cấu trúc và khắc phục sự cố kỹ thuật qua các đợt phát triển.

---

## 1. Sự cố 404 Event ID trên Client Attendee

- **Nguyên nhân gốc:** `GET /api/events/:id` trả 404 khi ID trong `client-atten/.env` (`VITE_EVENT_ID`) trỏ tới một ObjectId không tồn tại trong database (ID tĩnh từ bản mẫu mock).
- **Giải pháp:** Chạy `npm run seed` trong `server` để sinh dữ liệu mẫu hợp lệ, sau đó cập nhật `VITE_EVENT_ID` tương ứng trong `client-atten/.env`.

---

## 2. Dọn dẹp Tập tin Dư thừa

- Đã loại bỏ `src/package.json` trùng lặp trong thư mục backend.
- Đã loại bỏ `src/config/index.js` (bản copy trùng lặp từ `sockets/index.js`).
- Đã loại bỏ dependency typo `mongdb: "*"` ở thư mục gốc và chuẩn hoá `package.json`.
- Đã dọn dẹp scaffold Figma Make (`.figma/make/site.json`, các plugin vite thừa) khỏi `client-scanner` và `client-atten`.

---

## 3. Cập nhật Hiện trạng Phân quyền & Tính Đúng đắn

- **Phân quyền Organizer:** Đã hoàn thiện trong `auth.middleware.js` (`ensureEventAccess`) — Organizer chỉ được phép thao tác và check-in các sự kiện thuộc cùng `organizationId` của mình.
- **Tính nhất quán Check-in:** Bọc multi-document transaction (hoặc 2-phase compensating rollback trên standalone MongoDB) cho `scanCheckIn` và `syncBatch`.
- **Độ bền Offline Sync:** Chuyển queue scanner từ `localStorage` sang `IndexedDB`, bổ sung fallback camera `@zxing/browser` và rate limit riêng cho endpoint sync.
