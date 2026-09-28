---
name: antigravity-reporting
description: "Quy chuẩn lập báo cáo tiến độ và kết quả kỹ thuật bắt buộc sau mỗi đợt làm việc của Antigravity AI Assistant, lưu trữ tập trung tại .agents/bao-cao-antigravity/."
---

# Skill: Antigravity Technical Reporting

Skill này quy định chuẩn mực lập báo cáo kỹ thuật bắt buộc sau mỗi đợt làm việc của AI Agent. Báo cáo đóng vai trò làm bằng chứng nghiệm thu, lưu vết kỹ thuật cho người dùng và các trợ lý AI khác (Codex, Claude) tiếp quản dự án.

## 1. Nguyên tắc Bắt buộc
1. **Bắt buộc ghi báo cáo:** Mọi đợt thực thi kỹ thuật (kể cả khi thất bại hoặc bị chặn do thiếu môi trường) đều phải tạo file báo cáo.
2. **Không che giấu lỗi:** Phải ghi rõ lỗi có sẵn, lỗi mới và phần chưa kiểm chứng; tuyệt đối không tuyên bố hoàn thành những phần chưa được test độc lập.
3. **Bảo mật thông tin:** Không ghi các chuỗi bí mật (API keys, JWT secrets, passwords) hoặc dữ liệu cá nhân nhạy cảm vào báo cáo.
4. **Định dạng đường dẫn:** Mọi tệp và hàm được đề cập đều phải có liên kết Markdown dạng `[TênTệp](file:///D:/path/to/file)`.

## 2. Quy ước Đặt tên File Báo cáo
Mọi báo cáo được lưu trong thư mục:
`D:\QLDA\qr-attendance-system\.agents\bao-cao-antigravity\`

Định dạng tên file theo thời gian địa phương:
- `YYYY-MM-DD_HH-mm-khao-sat.md` — Báo cáo khảo sát hiện trạng & baseline.
- `YYYY-MM-DD_HH-mm-tich-hop-cong-cu.md` — Báo cáo tích hợp GitNexus, UI/UX Pro Max, MCP.
- `YYYY-MM-DD_HH-mm-cai-tien.md` — Báo cáo các đợt cải tiến mã nguồn và giao diện.
- `README.md` — Mục lục liên kết toàn bộ báo cáo theo trình tự thời gian.

## 3. Cấu trúc Chuẩn của Một File Báo cáo
Mỗi file báo cáo bao gồm các mục:
1. **Thông tin chung:** Thời gian, người thực hiện, vị trí thư mục, mục tiêu của đợt làm việc.
2. **Phát hiện & Hiện trạng (có liên kết file):** Chi tiết các vấn đề hoặc đặc điểm phát hiện được trong mã nguồn.
3. **Các thay đổi đã thực hiện:** Chi tiết thay đổi code theo từng module/tệp, lý do và giải pháp kiến trúc.
4. **Công cụ sử dụng & Phiên bản:** Phiên bản CLI, runtime, tham số lệnh đã chạy.
5. **Lệnh và kết quả kiểm chứng:** Bảng đối soát lệnh kiểm thử (tsc, build, test), thời gian chạy và trạng thái pass/fail.
6. **Vấn đề còn lại & Hướng xử lý tiếp theo:** Các giới hạn chưa khắc phục, việc cần làm trong đợt tiếp theo.
