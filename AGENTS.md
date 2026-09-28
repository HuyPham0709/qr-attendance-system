# QR Attendance System — Master AI Developer & Agent Guide

Chào mừng bạn đến với dự án **Hệ thống Điểm danh & Soát vé QR (QR Attendance System)**. Tài liệu này đóng vai trò làm chỉ dẫn trung tâm cho các trợ lý lập trình AI (Antigravity, OpenAI Codex, Claude Code, Cursor...) khi làm việc tại repository này.

---

## 1. Cấu trúc Chỉ dẫn & Tài liệu Chi tiết

Mọi thông tin kiến trúc, tiến độ và quy chuẩn kỹ thuật được tổ chức tập trung trong thư mục [.agents/](file:///D:/QLDA/qr-attendance-system/.agents/):

- **Tổng quan Kiến trúc & Bản đồ API:** Xem [.agents/project-overview.md](file:///D:/QLDA/qr-attendance-system/.agents/project-overview.md)
  - Bao gồm chi tiết 4 thành phần: Server (`:5000`), Client Admin (`:5173`), Client Scanner (`:5174`), Client Attendee (`:8443`).
  - Quy chế xác thực HttpOnly Cookie, mã hóa token AES-256-GCM + HMAC-SHA256, Geo-fencing, và hàng đợi Offline Sync.
- **Bảng Tiến độ & Kanban Task Board:** Xem [.agents/task-board.md](file:///D:/QLDA/qr-attendance-system/.agents/task-board.md)
  - Theo dõi danh mục công việc theo các trạng thái `BACKLOG`, `IN_PROGRESS`, `BLOCKED`, `DONE`.
- **Thư mục Báo cáo Nghiệm thu:** Xem [.agents/bao-cao-antigravity/](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/)
  - Chứa toàn bộ báo cáo khảo sát, tích hợp công cụ và nhật ký cải tiến qua từng đợt.

---

## 2. Các Quy định Bắt buộc khi Sửa đổi Mã nguồn

1. **Bảo toàn thay đổi chưa commit:**
   - Repository có nhiều thay đổi chưa commit (bao gồm tái cấu trúc TypeScript MVC của app Scanner và tối ưu server).
   - Tuyệt đối **không chạy `git reset`, `git clean`, `git checkout` đè file**, không xóa file untracked.
2. **Quy trình 6 bước phát triển:**
   - Tuân thủ skill [.agents/skills/project-management/SKILL.md](file:///D:/QLDA/qr-attendance-system/.agents/skills/project-management/SKILL.md).
   - Khảo sát hiện trạng → Định phạm vi → Phân tích tác động bằng GitNexus → Cải tiến đợt nhỏ → Kiểm chứng độc lập → Cập nhật task board và báo cáo.
3. **Báo cáo bắt buộc:**
   - Sau mỗi đợt công việc, bắt buộc lập báo cáo theo chuẩn [.agents/skills/antigravity-reporting/SKILL.md](file:///D:/QLDA/qr-attendance-system/.agents/skills/antigravity-reporting/SKILL.md).

---

## 3. Công cụ Hỗ trợ Kỹ thuật

### 3.1 GitNexus — Codebase Knowledge Graph Engine
Chỉ mục kiến trúc đồ thị của toàn bộ codebase đã được thiết lập tại `.gitnexus/`:
- **Truy vấn luồng thực thi:**
  ```powershell
  npx gitnexus query "<từ khoá hoặc luồng>"
  ```
- **Phân tích tác động (Blast Radius) trước khi sửa:**
  ```powershell
  npx gitnexus impact "<tên hàm hoặc component>"
  ```
- **Cập nhật lại chỉ mục sau khi sửa đổi:**
  ```powershell
  npx gitnexus analyze --skip-agents-md
  ```

### 3.2 UI/UX Pro Max — Design Intelligence Engine
Bộ quy chuẩn thiết kế chuyên sâu đã được tích hợp tại [.agents/skills/ui-ux-pro-max/](file:///D:/QLDA/qr-attendance-system/.agents/skills/ui-ux-pro-max/):
- **Tra cứu design system & UX guidelines:**
  ```powershell
  python .agents/skills/ui-ux-pro-max/scripts/search.py "Event Management" --design-system
  python .agents/skills/ui-ux-pro-max/scripts/search.py "offline sync" --domain ux
  ```
- Tuân thủ độ tương phản text 4.5:1, kích thước nút cảm ứng mobile `min-h-[48px]`, trạng thái `focus-visible` cho bàn phím, phân biệt rõ ràng giữa "Đã lưu offline" và "Server đã xác nhận".

---

## 4. Hướng dẫn Chạy Dev Server & Kiểm thử Thực tế

> [!IMPORTANT]
> **Đính chính thông tin cũ:** Các file `AGENTS.md` trong thư mục con do Figma Make sinh ra có ghi "A Vite dev server is already running on $PORT". Thông tin đó không áp dụng cho môi trường dev cục bộ. Khi phát triển, bạn cần khởi chạy các dịch vụ độc lập:

1. **Backend Server (`server/`):**
   ```powershell
   cd server
   npm run dev    # Chạy ở cổng 5000 (nodemon src/server.js)
   npm test       # Chạy bộ unit test
   ```
2. **Client Soát vé (`client-scanner/`):**
   ```powershell
   cd client-scanner
   npm run dev    # Chạy ở cổng 5174 (Vite)
   npx tsc --noEmit
   npm run build
   ```
3. **Client Quản trị (`client-admin/`):**
   ```powershell
   cd client-admin
   npm run dev    # Chạy ở cổng 5173 (Vite)
   npx tsc --noEmit
   npm run build
   ```
4. **Client Khán giả (`client-atten/`):**
   ```powershell
   cd client-atten
   npm run dev    # Chạy ở cổng 8443 (Vite)
   npx tsc --noEmit
   npm run build
   ```
