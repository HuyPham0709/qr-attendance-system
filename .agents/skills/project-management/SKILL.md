---
name: project-management
description: "Quy trình quản lý công việc chuẩn Antigravity: Đọc hiện trạng -> Xác định phạm vi -> Phân tích tác động bằng GitNexus -> Triển khai đợt nhỏ -> Kiểm chứng độc lập -> Cập nhật task board."
---

# Skill: Antigravity Project Management

Skill này hướng dẫn AI Agent thực hiện các nhiệm vụ phát triển, tối ưu hoặc sửa lỗi trong dự án Hệ thống Điểm danh QR theo quy trình 6 bước chuẩn mực, an toàn và có khả năng truy vết cao.

## Quy trình Thực thi 6 Bước

### Bước 1: Khảo sát & Bảo toàn Hiện trạng (Survey & Baseline)
- Kiểm tra `git status` và `git diff` trước khi sửa đổi bất kỳ tệp nào.
- Nhận diện các thay đổi chưa commit để tuyệt đối không ghi đè, clean hay revert công việc sẵn có.
- Kiểm tra tài liệu chỉ dẫn gần nhất và các báo cáo trước đó tại `.agents/bao-cao-antigravity/`.

### Bước 2: Xác định Phạm vi & Kế hoạch Thực hiện (Scoping)
- Xác định rõ danh mục file bị ảnh hưởng trực tiếp.
- Phân tách nhiệm vụ lớn thành các đợt thay đổi nhỏ (small batches) có tính độc lập cao.
- Cập nhật trạng thái `IN_PROGRESS` trên [.agents/task-board.md](file:///D:/QLDA/qr-attendance-system/.agents/task-board.md).

### Bước 3: Phân tích Tác động với GitNexus (Impact Analysis)
- Sử dụng công cụ đồ thị tri thức GitNexus để kiểm tra bán kính ảnh hưởng:
  ```powershell
  npx gitnexus impact "<TênHàmHoặcFile>"
  ```
- Kiểm tra các luồng thực thi (Processes) liên quan:
  ```powershell
  npx gitnexus query "<TênTínhNăngHoặcTừKhoá>"
  ```
- Đánh giá xem thay đổi có làm gãy vỡ các hàm gọi phía trên (upstream callers) hoặc vi phạm hợp đồng API hay không.

### Bước 4: Triển khai Cải tiến theo Chuẩn UI/UX (Implementation)
- Áp dụng các quy tắc thiết kế từ skill `ui-ux-pro-max` (màu sắc, typography, responsive, tương phản WCAG, trạng thái loading/empty/error).
- Viết code sạch, có chú thích giải thích lý do xử lý kỹ thuật (không chỉ thuật lại cú pháp code).
- Giữ nguyên các comment và logic không liên quan.

### Bước 5: Kiểm chứng Độc lập (Independent Verification)
- **Kiểm tra kiểu dữ liệu:** Chạy `npx tsc --noEmit` trong các thư mục client bị tác động.
- **Kiểm tra đóng gói:** Chạy `npm run build` để đảm bảo bundle Vite không lỗi.
- **Kiểm tra logic backend:** Chạy `npm test` trong thư mục `server/`.
- Phân biệt rõ lỗi có sẵn (baseline bug) với lỗi mới phát sinh nếu có.

### Bước 6: Cập nhật Tiến độ & Lập Báo cáo (Reporting)
- Cập nhật trạng thái công việc thành `DONE` hoặc `BLOCKED` trên `task-board.md` kèm bằng chứng.
- Kích hoạt skill `antigravity-reporting` để ghi nhận báo cáo vào `.agents/bao-cao-antigravity/`.
