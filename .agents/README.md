# Antigravity Workspace Customizations & Agent Directory

Thư mục `.agents/` là **Workspace Customizations Root** chính thức của Antigravity AI Assistant cho dự án Hệ thống Điểm danh & Soát vé QR (`qr-attendance-system`).

## 1. Cấu trúc Thư mục

```text
.agents/
├── README.md                           # Tài liệu giới thiệu thư mục .agents
├── project-overview.md                 # Kiến trúc hệ thống, bản đồ API, xác thực & luồng nghiệp vụ
├── task-board.md                       # Bảng Kanban theo dõi công việc (Backlog, Doing, Done)
├── mcp_config.json                     # Cấu hình MCP Server cấp workspace (GitNexus)
├── skills/                             # Thư mục chứa các Skills nạp theo yêu cầu
│   ├── project-management/             # Quy trình 6 bước quản lý công việc chuẩn Antigravity
│   │   └── SKILL.md
│   ├── antigravity-reporting/          # Quy chuẩn lập báo cáo bắt buộc sau mỗi đợt thực thi
│   │   └── SKILL.md
│   └── ui-ux-pro-max/                  # Design Intelligence Engine (UI/UX Pro Max)
│       ├── SKILL.md
│       ├── data/                       # Bộ quy chuẩn CSS, màu, font, UX guidelines
│       └── scripts/                    # Script tìm kiếm và sinh design system
└── bao-cao-antigravity/                # Lưu trữ các báo cáo khảo sát, tích hợp, cải tiến
    ├── README.md                       # Mục lục liên kết các báo cáo
    ├── 2026-09-22_14-20-khao-sat.md    # Báo cáo khảo sát hiện trạng & baseline
    ├── 2026-09-22_14-20-tich-hop-cong-cu.md # Báo cáo tích hợp GitNexus & UI/UX Pro Max
    └── ...
```

## 2. Các Quy định Vận hành Dành cho AI Agents (Codex, Antigravity, Claude)
1. **Đọc hiện trạng trước khi sửa:** Luôn kiểm tra `git status`, `git diff` và tham chiếu [task-board.md](file:///D:/QLDA/qr-attendance-system/.agents/task-board.md).
2. **Không phá vỡ uncommitted changes:** Không chạy các lệnh hoàn tác destructive (`git reset --hard`, `git clean -fd`, v.v.).
3. **Phân tích tác động với GitNexus:** Sử dụng `npx gitnexus impact "<symbol>"` trước khi thay đổi các service/controller cốt lõi.
4. **Áp dụng chuẩn UI/UX Pro Max:** Tra cứu qua `python .agents/skills/ui-ux-pro-max/scripts/search.py` để đảm bảo a11y, responsive, contrast, và trạng thái giao diện chuẩn.
5. **Báo cáo bắt buộc:** Sau mỗi đợt làm việc (kể cả khi gặp lỗi/bị chặn), bắt buộc ghi lại báo cáo chi tiết vào thư mục `bao-cao-antigravity/`.
