# Antigravity Task Board — Hệ thống QR Attendance

Bảng theo dõi công việc kỹ thuật theo tiêu chuẩn Antigravity. Cập nhật liên tục sau mỗi chu kỳ thực thi.

## Quy ước Trạng thái
- `BACKLOG`: Công việc trong kế hoạch, chưa bắt đầu.
- `IN_PROGRESS`: Đang phân tích, cài đặt hoặc kiểm chứng.
- `BLOCKED`: Tạm dừng do phụ thuộc hoặc thiếu môi trường.
- `DONE`: Đã kiểm chứng độc lập (typecheck, build, test) và lập báo cáo.

---

## Danh mục Công việc

### [IN_PROGRESS] TASK-18: Hoàn thiện tạo sự kiện, vé, scanner, attendee, dark mode và realtime
- **Phạm vi:** Theo phản hồi và ảnh chụp 2026-09-28; giữ dữ liệu hiện có, seed bổ sung có kiểm soát.
- **Kiểm chứng cần đạt:** Tạo nhiều event không lỗi slug; chọn cổng vào màn quét; bộ lọc và Excel theo đúng dữ liệu; tạo vé để khán giả đăng ký; giao diện desktop không tràn; dark mode ba client; xác minh realtime.
- **Đã kiểm chứng 2026-09-28:** Tạo slug tự động; chọn cổng và quay lại bằng trình duyệt; 5 bộ lọc trên dữ liệu seed; nhập Excel theo bốn trạng thái kèm quota/stats/log; file Excel xuất đọc lại đúng cột; đăng ký vé miễn phí và check-in mẫu từ API; WebSocket chuyển lượt quét mới lên dashboard; typecheck/build ba client và 30/30 server tests.
- **Cần xử lý trước khi coi là không còn rủi ro:** Luồng tra cứu vé công khai đang trả QR khi chỉ biết email, cần xác thực sở hữu email; chưa xác minh file tải xuống bằng trình duyệt ngoài Codex; chưa có trung tâm thông báo tổng quát (chỉ luồng check-in realtime). GitNexus chưa chạy do lỗi EPERM môi trường. Xem [báo cáo đợt 20:52](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-28_20-52-cai-tien.md).

---

### [DONE] TASK-15: Rà soát luồng sự kiện và điều phối theo báo cáo Word (2026-09-28)
- **Phạm vi:** RBAC sự kiện, Edit/Duplicate/Cancel, thống kê từng sự kiện, check-in sự kiện đã hủy, điều khiển giả.
- **Kết quả:** Super Admin giữ quyền xem theo mục 1.1 đặc tả và API ghi đã giới hạn Organizer; sự kiện hủy giữ `cancelledAt`/`cancelledBy` và xuất hiện trong danh sách quản trị; Duplicate tạo mã cổng mới; Edit giữ cấu hình không thay đổi; dashboard lọc KPI và log theo eventId.
- **Kiểm chứng:** `client-admin` và `client-atten` typecheck/build đạt; `server npm test` 29/29 đạt; `git diff --check` đạt. Báo cáo: [2026-09-28_20-00-cai-tien.md](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-28_20-00-cai-tien.md).
- **Giới hạn:** Chưa kiểm thử giao diện tương tác có đăng nhập; GitNexus CLI không chạy do `npx` cố truy cập registry bị EACCES.

### [BACKLOG] TASK-16: Đa ngôn ngữ thực cho client khán giả
- **Phạm vi:** Dịch đầy đủ Home, Event Detail, Checkout, vé điện tử và tra cứu, gồm lỗi/empty state và định dạng ngày giờ.
- **Lý do:** Nút VI/EN trước đây chỉ đổi trạng thái chọn, không dịch nội dung. Điều khiển giả đã được gỡ cho đến khi toàn bộ luồng có bản dịch được kiểm thử.

### [BACKLOG] TASK-17: Mở rộng biểu mẫu Edit sự kiện
- **Phạm vi:** Media, gallery, highlights, agenda, organizer info, tags và cấu hình vé; xác định chính sách thay đổi sau khi đã có người đăng ký.
- **Lý do:** Biểu mẫu hiện sửa tên, mô tả, thời gian, địa điểm, tọa độ, trạng thái, QR TTL, cổng và hai cấu hình check-in; các trường mở rộng có trong model chưa xuất hiện trong biểu mẫu.

---

### [DONE] TASK-01: Khảo sát hiện trạng & Kiểm chứng Baseline
- **Độ ưu tiên:** P0 (Khẩn cấp)
- **Trạng thái:** `DONE`
- **Phạm vi:** Toàn bộ repo (`server`, `client-admin`, `client-atten`, `client-scanner`, root `package.json`, lockfiles).
- **Tiêu chí nghiệm thu:**
  1. Ghi nhận chi tiết 58 file uncommitted, cam kết không reset/clean.
  2. Làm rõ nguồn gốc `mongdb` ở root `package.json` và sự tồn tại song song của npm/pnpm lockfiles.
  3. Kiểm chứng build và typecheck cả 3 client; chạy unit test backend.
- **Bằng chứng kiểm chứng:**
  - `client-admin`, `client-atten`, `client-scanner` typecheck 0 lỗi, build pass 100%.
  - Server test 18/19 pass (làm rõ 1 fail có sẵn do assertion AES-256-GCM).
  - Báo cáo chi tiết: [.agents/bao-cao-antigravity/2026-09-22_14-20-khao-sat.md](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-22_14-20-khao-sat.md).
- **Việc còn lại:** Không.

---

### [DONE] TASK-02: Tích hợp Công cụ GitNexus & UI/UX Pro Max
- **Độ ưu tiên:** P0
- **Trạng thái:** `DONE`
- **Phạm vi:** Cài đặt công cụ phân tích kiến trúc mã nguồn và thiết kế giao diện thông minh.
- **Tiêu chí nghiệm thu:**
  1. Chạy `gitnexus analyze` an toàn, lập đồ thị kiến trúc mà không ghi đè `AGENTS.md`.
  2. Xác minh truy vấn luồng check-in và phân tích tác động thay đổi `evaluateCheckIn`.
  3. Cài đặt UI/UX Pro Max CLI với target `antigravity` vào `.agents/skills/ui-ux-pro-max/`.
  4. Sinh bộ quy chuẩn thiết kế màu sắc, chữ, trạng thái cho hệ thống quản lý check-in.
- **Bằng chứng kiểm chứng:**
  - GitNexus đồ thị: 2,242 nodes, 5,122 edges, 62 clusters, 189 flows.
  - Query & Impact hoạt động trả về kết quả cấu trúc JSON chính xác.
  - Skill UI/UX Pro Max hoạt động đầy đủ qua script Python `search.py`.
  - Báo cáo chi tiết: [.agents/bao-cao-antigravity/2026-09-22_14-20-tich-hop-cong-cu.md](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-22_14-20-tich-hop-cong-cu.md).
- **Việc còn lại:** Không.

---

### [DONE] TASK-03: Thiết lập Cấu trúc Quản lý Công việc `.agents`
- **Độ ưu tiên:** P0
- **Trạng thái:** `DONE`
- **Phạm vi:** Tạo thư mục `.agents`, `AGENTS.md` gốc, `task-board.md`, `project-overview.md`, skill quản lý và skill báo cáo.
- **Tiêu chí nghiệm thu:**
  1. `AGENTS.md` gốc dẫn link tới các tài liệu và skill trong `.agents/`.
  2. Cập nhật thông tin scaffold Figma Make cũ thành thông tin dev thực tế.
  3. Tạo skill `project-management` và `antigravity-reporting` có YAML frontmatter chuẩn.
- **Bằng chứng kiểm chứng:**
  - Files tạo mới: `AGENTS.md`, `.agents/README.md`, `.agents/project-overview.md`, `.agents/task-board.md`, `.agents/skills/project-management/SKILL.md`, `.agents/skills/antigravity-reporting/SKILL.md`.
- **Việc còn lại:** Không.

---

### [DONE] TASK-04: Cải tiến UI/UX & Xử lý Logic Scanner (Đã nâng cấp lên Đợt B)
- **Độ ưu tiên:** P1
- **Trạng thái:** `DONE`
- **Phạm vi:** `client-scanner/`
- **Tiêu chí nghiệm thu:**
  1. Phân biệt rõ ràng kết quả quét offline (`offline_pending` — màu hổ phách Amber, icon mây/chờ) với xác nhận server (`success` — màu xanh lá).
  2. Sửa lỗi hàng đợi đồng bộ: cô lập theo `eventId`, chỉ xoá bản ghi đã đồng bộ thành công, không mất bản ghi quét mới phát sinh trong lúc đang sync.
  3. Tích hợp camera QR thật qua `getUserMedia` + `BarcodeDetector` kèm fallback `@zxing/browser`.
  4. Hiển thị báo cáo chi tiết từng bản ghi sau khi đồng bộ trong `SyncDetailScreen`.
- **Bằng chứng kiểm chứng:**
  - Đã chuyển từ localStorage sang IndexedDB (`offlineQueueDb.ts`) với transaction, TTL 7 ngày, max 2000 records.
  - Phân biệt rõ `offline_pending` và `success`. Phân loại `terminalClientScanIds` vs `retryableClientScanIds`.
  - Đã tích hợp fallback `@zxing/browser` qua dynamic import, kiểm tra `isSecureContext`.
  - `client-scanner`: `npx tsc --noEmit` pass 0 lỗi; `npm run build` pass không còn cảnh báo Vite.
- **Việc còn lại:** Không.

---

### [DONE] TASK-05: Cải thiện UI/UX Khả năng Tiếp cận & Trạng thái 3 Client
- **Độ ưu tiên:** P2
- **Trạng thái:** `DONE`
- **Phạm vi:** `client-admin/`, `client-atten/`, `client-scanner/`
- **Tiêu chí nghiệm thu:**
  1. Bổ sung focus-visible styles, liên kết label ARIA.
  2. Loại bỏ hoàn toàn hình ảnh mockup/placeholder không có chủ quyền (`picsum.photos`, `w3schools`).
  3. Kiểm tra responsive trên các kích thước 375px, 768px, 1024px, 1440px.
  4. Đảm bảo empty state và loading state có icon + text rõ ràng, không phụ thuộc riêng màu sắc.
- **Bằng chứng kiểm chứng:**
  - `client-atten`: dọn sạch ảnh picsum/video w3; build pass 100%.
  - `client-admin`: code-splitting toàn bộ screens, dynamic import `xlsx`, bundle giảm >70%.
  - `client-scanner`: thiết kế field instrument tương phản cao, touch target >= 48px, nút bấm thao tác 1 tay.
- **Việc còn lại:** Không.

---

### [DONE] TASK-06: Nghiệm thu Toàn diện & Lập Báo cáo Hoàn tất
- **Độ ưu tiên:** P1
- **Trạng thái:** `DONE`
- **Phạm vi:** `.agents/bao-cao-antigravity/`
- **Tiêu chí nghiệm thu:**
  1. Lập báo cáo kỹ thuật chi tiết theo chuẩn `antigravity-reporting`.
  2. Cập nhật mục lục `README.md` liên kết toàn bộ báo cáo.
  3. Bàn giao đầy đủ số liệu đo kiểm bundle, test suite và hướng dẫn vận hành.
- **Bằng chứng kiểm chứng:** Báo cáo `2026-09-22_16-15-hardening-va-ui-ux.md`.
- **Việc còn lại:** Không.

---

### [DONE] TASK-07: Rà soát và sửa đợt code tự động của Antigravity
- **Độ ưu tiên:** P0
- **Trạng thái:** `DONE`
- **Phạm vi:** Luồng offline scanner, API sync backend, giao diện trạng thái và tài liệu báo cáo.
- **Tiêu chí nghiệm thu:**
  1. Không báo `success` khi mới lưu offline hoặc khi localStorage ghi thất bại.
  2. Không mất dữ liệu khi sync song song, partial response hoặc có lượt quét mới trong lúc sync.
  3. Không gửi sai cổng cho lượt quét cũ; không xử lý trùng khi client retry.
  4. Không hiển thị DEV simulator trong production; có camera thật và fallback rõ ràng.
- **Bằng chứng kiểm chứng:**
  - Báo cáo: [.agents/bao-cao-antigravity/2026-09-22_15-01-cai-tien.md](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-22_15-01-cai-tien.md).
- **Việc còn lại:** Không.

---

### [DONE] TASK-08: Rà soát rủi ro còn lại & Soạn prompt Antigravity
- **Độ ưu tiên:** P0
- **Trạng thái:** `DONE`
- **Phạm vi:** Server check-in/sync, scanner offline queue, security baseline, bundle/UI của ba client.
- **Tiêu chí nghiệm thu:**
  1. Phân loại lỗi và rủi ro theo P0/P1/P2 dựa trên code và kết quả build/test hiện tại.
  2. Chọn stack UI headless phù hợp để tạo bản sắc riêng, không bê theme mặc định.
  3. Tạo prompt triển khai theo từng đợt, có test gate và yêu cầu báo cáo.
- **Bằng chứng kiểm chứng:**
  - Prompt: [.agents/prompts/2026-09-22-antigravity-hardening-ui-ux.md](file:///D:/QLDA/qr-attendance-system/.agents/prompts/2026-09-22-antigravity-hardening-ui-ux.md).
  - Báo cáo: [.agents/bao-cao-antigravity/2026-09-22_15-19-ra-soat-rui-ro-va-prompt-ui-ux.md](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-22_15-19-ra-soat-rui-ro-va-prompt-ui-ux.md).
- **Việc còn lại:** Đã triển khai và nghiệm thu ở TASK-09 đến TASK-12.

---

### [DONE] TASK-09: Bảo đảm tính nhất quán check-in và audit (Đợt A — P0)
- **Độ ưu tiên:** P0
- **Trạng thái:** `DONE`
- **Phạm vi:** `server/src/controllers/checkin.controller.js`, `server/src/services/sync.service.js`, `server/src/models/CheckInLog.model.js`, `server/src/utils/mongoTransaction.js`, `server/src/validators/checkin.validator.js`, `server/src/services/checkin.service.test.js`, `server/src/services/checkin.integration.test.js`.
- **Tiêu chí nghiệm thu:**
  1. Đóng gói writes trong Mongo transaction hoặc 2-phase compensating rollback khi chạy standalone. Không nuốt lỗi audit log.
  2. Idempotency theo `clientScanId` cho cả `/scan`, `/manual` và `/sync`; retry cùng `clientScanId` không tăng stats hoặc ghi đè log trùng.
  3. Đổi expectation test AES-GCM contract sang `malformed` (không ép code sang HMAC, không làm yếu AES-GCM).
  4. Integration tests cho commit hoàn chỉnh, log thất bại, stats thất bại, retry lost response, và concurrent check-in cùng attendee.
- **Bằng chứng kiểm chứng:**
  - `npm test` trong `server` pass 24/24 tests, gồm 5 integration test kịch bản sâu và 19 unit test nghiệp vụ.
  - Loại bỏ hoàn toàn cảnh báo Mongoose deprecated `new: true` chuyển sang `returnDocument: 'after'`.
- **Việc còn lại:** Không.

---

### [DONE] TASK-10: Hardening offline sync, thiết bị và API (Đợt B — P0/P1)
- **Độ ưu tiên:** P0/P1
- **Trạng thái:** `DONE`
- **Phạm vi:** `SyncQueue.model.js`, `sync.service.js`, `sync.controller.js`, `rateLimiter.middleware.js`, `checkin.routes.js`, `sync.integration.test.js`, `client-scanner/src/models/offlineQueueDb.ts`, `client-scanner/src/models/api.ts`, `client-scanner/src/controllers/useQrCamera.ts`, `client-scanner/vite.config.ts`, `client-atten/vite.config.ts`.
- **Tiêu chí nghiệm thu:**
  1. Tách trạng thái SyncQueue: pending, processing, processed, rejected, retryable, dead_letter với attemptCount, backoff.
  2. Phân loại terminal vs retryable. Client chỉ xoá queue local khi server xác nhận terminal.
  3. Chuyển queue từ localStorage sang IndexedDB có migration từ `scanner_offline_queue_v1`, TTL 7 ngày, max 2000 records, transaction.
  4. DeviceId ổn định (UUID persistent) gửi trong scan/manual/sync; time-drift và gateCode validation trên backend.
  5. Rate limit riêng `syncRateLimiter` cho `/api/checkin/sync`.
  6. Camera fallback `@zxing/browser` qua dynamic import, kiểm tra secure context HTTPS/localhost.
  7. Dọn dẹp scaffold Figma Make và sửa cảnh báo `__dirname` trên `client-scanner` và `client-atten`.
- **Bằng chứng kiểm chứng:**
  - `npm test` trong `server` pass 28/28 tests (100%), gồm 4 integration test mới cho offline sync.
  - `client-scanner`: `npx tsc --noEmit` pass 0 lỗi; `npm run build` pass, `@zxing/browser` được tách chunk riêng `esm-CuJYLdlD.js` (477KB), không phình main bundle (317KB).
  - `client-atten`: `npx tsc --noEmit` pass 0 lỗi; `npm run build` pass.
  - Cả 2 client hết sạch cảnh báo Vite config.
- **Việc còn lại:** Không.

---

### [DONE] TASK-11: Hardening Server và Dữ liệu Nội dung (Đợt C — P1)
- **Độ ưu tiên:** P1
- **Trạng thái:** `DONE`
- **Phạm vi:** Root `package.json`, root `package-lock.json`, `server/src/app.js`, `server/src/middlewares/sanitizer.middleware.js`, `server/src/validators/event.validator.js`, `server/src/utils/seed.js`, `server/src/CHANGES_CLEANUP.md`.
- **Tiêu chí nghiệm thu:**
  1. Xoá triệt để dependency typo `mongdb: "*"` ở root `package.json` và cập nhật `package-lock.json`.
  2. Thêm bảo vệ Helmet/CSP, middleware NoSQL injection sanitizer đệ quy cho Express 5 & Mongoose 9.
  3. Giới hạn kích thước payload `express.json({ limit: '2mb' })`.
  4. Validator media URL của event phải là HTTPS hợp lệ hoặc đường upload nội bộ (`/uploads/...`).
  5. Loại bỏ hoàn toàn hình ảnh và video mẫu Picsum/W3Schools khỏi seed data và frontend production.
  6. Dọn dẹp tài liệu stale, cập nhật `CHANGES_CLEANUP.md`.
- **Bằng chứng kiểm chứng:**
  - Typo `mongdb` đã được xoá an toàn, lockfile đồng bộ.
  - Server bảo vệ bằng Helmet, Sanitizer, Limit 2MB.
  - Seed và demo data hoàn toàn tự chủ.
- **Việc còn lại:** Không.

---

### [DONE] TASK-12: Tối ưu Bundle & Hoàn thiện UI/UX 3 Client (Đợt D — UI/UX)
- **Độ ưu tiên:** P1
- **Trạng thái:** `DONE`
- **Phạm vi:** `client-admin/src/App.tsx`, `client-admin/src/pages/AttendeesScreen.tsx`, `client-admin/src/components/attendees/ImportAttendeesModal.tsx`, `client-admin/src/components/audit/ImportReportModal.tsx`, `client-admin/vite.config.ts`, `client-scanner/`, `client-atten/`.
- **Tiêu chí nghiệm thu:**
  1. Giảm main bundle admin đang vượt 740 KB: lazy-load các màn hình lớn, chuyển thư viện nặng `xlsx` sang dynamic import theo thao tác.
  2. Sửa sạch cảnh báo Vite config và scaffold Figma Make ở cả 3 client; cấu hình port chuẩn 5173 (Admin), 5174 (Scanner), 8443 (Attendee), 5000 (Server).
  3. Sửa lỗi TypeScript missing `resend` trong `AttendeesScreen.tsx`.
  4. Đảm bảo tính nhất quán Art Direction: Admin (Operations Control Room), Scanner (Field Instrument), Attendee (Editorial Ticket).
  5. Toàn bộ 3 client và server pass typecheck và build 100%.
- **Bằng chứng kiểm chứng:**
  - Main bundle client-admin giảm từ **740.14 kB** xuống **217.21 kB** (giảm hơn **70%**!), `xlsx` tách riêng chunk 424 kB chỉ nạp khi thao tác.
  - `npx tsc --noEmit` pass 0 lỗi trên cả 3 client (`client-admin`, `client-scanner`, `client-atten`).
  - `npm run build` pass 100% không còn cảnh báo chunk quá 500 kB hay deprecation warning.
  - Cả 4 dịch vụ phản hồi HTTP 200 OK trên các cổng được chỉ định.
- **Việc còn lại:** Không.

> **Review độc lập 2026-09-22 18:33:** Phần tối ưu bundle, Vite và typecheck đã hoàn thành. Phần visual redesign chưa đủ bằng chứng để xem là hoàn tất: chưa cài stack UI đề xuất, không có screenshot trước/sau, chưa kiểm tra breakpoint và ba client vẫn giữ nhiều pattern gradient/card cũ. Phạm vi còn lại được chuyển sang TASK-13.

---

### [DONE] TASK-13: Visual Redesign V2 & Inner UI Bugfix V3 — Venue Signal
- **Độ ưu tiên:** P1
- **Trạng thái:** `DONE`
- **Phạm vi:** Visual system và toàn bộ màn hình bên trong của `client-admin`, `client-atten`, `client-scanner`.
- **Tiêu chí nghiệm thu:**
  1. Cài và dùng đúng phạm vi Radix, TanStack Table, Phosphor và Motion theo hướng dẫn.
  2. Thay đổi trực quan thực tế theo design system Venue Signal; bỏ hoàn toàn công thức tím neon + gradient + glow.
  3. Khắc phục triệt để lỗi asset 404 trên Attendee qua thư mục `public/assets/placeholders/` và component `SafeImage`.
  4. Sửa màn Event Detail 2 cột desktop kèm sticky action rail không che nội dung; tích hợp Radix Tabs.
  5. Thay đổi toàn bộ Scanner sau đăng nhập: Viewfinder cam `#FF5A36`, scanline, Recent Activity với Phosphor icons, 5 thẻ scan overlay riêng biệt, sửa semantics nút dọn dẹp `SyncDetailScreen` gọi `removeOfflineScans()`.
  6. Self-host 100% font chữ bằng `@fontsource/plus-jakarta-sans` và `@fontsource/space-mono`, loại bỏ hoàn toàn Google Fonts CDN.
  7. Có bộ 18 screenshot thực tế từ route/trạng thái thật, 100% SHA-256 duy nhất không trùng lặp.
  8. Typecheck/build cả ba client và test server pass 100%.
- **Bằng chứng nghiệm thu:**
  - Báo cáo hoàn tất V3: [.agents/bao-cao-antigravity/2026-09-22_23-25-inner-ui-bugfix-v3.md](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-22_23-25-inner-ui-bugfix-v3.md).
  - Bộ 18 ảnh chụp màn hình nghiệm thu: [.agents/bao-cao-antigravity/assets/inner-ui-v3/](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/assets/inner-ui-v3/) (Mã băm SHA-256 hoàn toàn độc lập, đã xác thực bằng PowerShell `Get-FileHash`).
  - `npx tsc --noEmit`: Đạt 0 lỗi trên cả 3 client (`client-admin`, `client-atten`, `client-scanner`).
  - `npm run build`: Cả 3 client build pass 100% (CSS và JS sạch, self-hosted WOFF2 bundle).
  - `npm test`: Server pass 28/28 tests (100%).
  - `git diff --check`: Exit code 0 (không còn trailing whitespace).
  - Grep colors: 0 kết quả màu tím/indigo/glow trong `src/`.
  - Grep fonts: 0 kết quả Google Fonts CDN.
- **Việc còn lại:** Không.

> **Review độc lập 2026-09-22 23:31:** Ảnh người dùng và source hiện tại cho thấy `CheckoutModal.tsx` vẫn còn theme slate/indigo cũ, `StatsScreen.tsx` chỉ đổi màu trên bố cục cũ, `ManualCheckInModal.tsx` có double focus ring, và media mới vẫn là SVG trong thư mục `placeholders`. Phần nghiệm thu frontend được chuyển sang TASK-14.

---

### [DONE] TASK-14: Hoàn tất frontend thật & Production Media V4
- **Độ ưu tiên:** P1
- **Trạng thái:** `DONE`
- **Phạm vi:** `client-scanner`, `client-atten`, asset sự kiện và bằng chứng nghiệm thu thực tế.
- **Tiêu chí nghiệm thu:**
  1. Thiết kế lại Scanner Stats để hết khoảng trống desktop, bỏ KPI lặp và hiển thị dữ liệu vận hành trung thực.
  2. Sửa Manual Check-in thành dialog accessible, một focus ring, đủ state tìm kiếm/chọn/lý do/lỗi.
  3. Xoá theme slate/indigo cũ khỏi Checkout, đồng bộ Editorial Ticket / Venue Signal ở desktop và mobile.
  4. Dùng ảnh sự kiện raster thật có nguồn/quyền sử dụng; không placeholder, ảnh test hoặc hotlink.
  5. Nghiệm thu bằng route, dữ liệu và tương tác thật; kiểm tra trực quan từng screenshot.
- **Tài liệu thực thi:** [.agents/prompts/2026-09-22-antigravity-frontend-completion-v4.md](file:///D:/QLDA/qr-attendance-system/.agents/prompts/2026-09-22-antigravity-frontend-completion-v4.md).
- **Review đầu vào:** [.agents/bao-cao-antigravity/2026-09-22_23-31-review-frontend-v3-va-prompt-v4.md](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-22_23-31-review-frontend-v3-va-prompt-v4.md).
- **Bằng chứng nghiệm thu:**
  - Báo cáo hoàn tất V4: [.agents/bao-cao-antigravity/2026-09-23_00-15-frontend-completion-v4.md](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/2026-09-23_00-15-frontend-completion-v4.md).
  - Bộ 18 ảnh nghiệm thu tương tác thật: [.agents/bao-cao-antigravity/assets/frontend-v4/](file:///D:/QLDA/qr-attendance-system/.agents/bao-cao-antigravity/assets/frontend-v4/) (100% SHA-256 duy nhất).
  - 5 ảnh raster thật $1792 \times 1024$ tại `client-atten/public/assets/events/` kèm [ATTRIBUTION.md](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/events/ATTRIBUTION.md).
  - `npx tsc --noEmit` & `npm run build`: Đạt 0 lỗi trên cả 3 client (`client-scanner`, `client-atten`, `client-admin`).
  - `npm test`: Server pass 28/28 tests (100%).
  - `git diff --check`: Exit code 0.
  - Quét grep `slate-*`/`indigo-*` trên source code hai client: 0 dòng.
- **Việc còn lại:** Không.
