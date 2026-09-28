# Prompt triển khai cho Antigravity Code — Hardening check-in và nâng cấp UI/UX

Bạn đang làm việc trong repository `D:\QLDA\qr-attendance-system`. Hãy trực tiếp triển khai theo từng đợt nhỏ, kiểm chứng sau mỗi đợt và lập báo cáo cuối tại `.agents/bao-cao-antigravity/`.

## 1. Đọc trước khi sửa

Đọc đầy đủ các file sau:

- `AGENTS.md`
- `.agents/project-overview.md`
- `.agents/task-board.md`
- `.agents/bao-cao-antigravity/2026-09-22_15-01-cai-tien.md`
- `.agents/skills/project-management/SKILL.md`
- `.agents/skills/antigravity-reporting/SKILL.md`
- `.agents/skills/ui-ux-pro-max/SKILL.md`
- `.agents/skills/gitnexus-impact-analysis/SKILL.md`

Working tree đang có nhiều thay đổi của người dùng. Tuyệt đối không chạy `git reset`, `git clean`, `git checkout --`, không xoá file untracked và không ghi đè thay đổi ngoài phạm vi. Trước mỗi đợt, ghi lại `git status --short` và danh sách file dự kiến sửa. Nếu GitNexus không chạy được vì lỗi native dependency, dùng `rg`, call sites, schema, route và test làm phương án dự phòng; ghi rõ giới hạn trong báo cáo.

## 2. Mục tiêu và thứ tự bắt buộc

Ưu tiên tính đúng của check-in và audit trước khi làm UI. Không làm một lần trên toàn repo. Hoàn thành và kiểm chứng từng đợt theo thứ tự P0 → P1 → UI.

### Đợt A — P0: tính nhất quán và audit của check-in

1. Hiện `server/src/controllers/checkin.controller.js` và `server/src/services/sync.service.js` cập nhật attendee, tăng `Event.stats.totalCheckedIn` và ghi `CheckInLog` bằng nhiều write độc lập. `writeLog` còn nuốt lỗi. Hãy đưa các write tạo nên một lần check-in vào một transaction MongoDB khi môi trường hỗ trợ replica set/Atlas. Nếu deployment hiện tại không bảo đảm transaction, triển khai durable outbox/reconciliation có trạng thái rõ ràng; không được báo check-in thành công khi audit/stat chưa có đường phục hồi chắc chắn.
2. Không nuốt lỗi ghi audit. Phân loại lỗi nghiệp vụ và lỗi hạ tầng. Retry không được tăng thống kê hoặc tạo log trùng.
3. Bổ sung integration test cho: commit hoàn chỉnh; log thất bại; stats thất bại; retry sau khi server commit nhưng response bị mất; hai request cùng `clientScanId`; hai request check-in đồng thời cùng attendee.
4. Test hiện tại tại `server/src/services/checkin.service.test.js` kỳ vọng `invalid_signature` sau khi sửa một ký tự ciphertext, trong khi AES-GCM từ chối ở bước decrypt và trả `malformed`. Không làm yếu AES-GCM và không ép code đi tiếp tới HMAC. Đổi tên/expectation của test để xác nhận ciphertext bị can thiệp luôn bị từ chối; giữ contract public nhất quán và không lộ chi tiết mật mã không cần thiết.

**Gate nghiệm thu đợt A:** toàn bộ server test pass; không có đường thành công nào bỏ mất audit hoặc tăng stats hai lần.

### Đợt B — P0/P1: độ bền của offline sync

1. `processPendingRecords` không được biến mọi exception thành thất bại vĩnh viễn. Tách trạng thái tối thiểu thành `pending`, `processing`, `processed`, `rejected`, `retryable`, `dead_letter`; có `attemptCount`, `lastErrorCode`, `nextRetryAt`, thời điểm nhận và thời điểm xử lý.
2. API sync phải cho client biết record nào là terminal và record nào cần retry. Client chỉ xoá queue local khi server xác nhận trạng thái terminal (`processed` hoặc từ chối nghiệp vụ chắc chắn). Lỗi DB, timeout, Redis/socket hoặc lỗi 5xx phải giữ record để retry với backoff và jitter.
3. Chuyển queue chứa QR token từ `localStorage` sang IndexedDB với migration từ key `scanner_offline_queue_v1`, schema version, TTL, giới hạn dung lượng/số bản ghi và thao tác transaction. Không ghi token vào log, UI, analytics hoặc báo cáo.
4. Gắn queue với `ownerUserId`, `eventId`, `gateCode`, `deviceId` và thời điểm capture. Nếu đăng xuất rồi tài khoản khác đăng nhập, không tự đồng bộ queue của người trước dưới danh tính người sau; hiển thị màn hình xử lý/handoff rõ ràng.
5. Tạo `deviceId` ổn định cho thiết bị và gửi trong scan/manual/sync. Backend lưu `serverReceivedAt`, kiểm tra `clientTimestamp` theo cửa sổ cấu hình, kiểm tra `gateCode` thuộc event và từ chối timestamp tương lai/quá cũ. Không tin timestamp/gate do client gửi.
6. Thêm rate limit riêng cho `/api/checkin/sync`, giới hạn body và số record mỗi batch theo hằng cấu hình. Thêm test batch quá lớn và spam retry.
7. `BarcodeDetector` không phổ biến trên mọi trình duyệt. Giữ fast path hiện tại và thêm fallback bằng `@zxing/browser` sau khi đo bundle; camera chỉ được coi là sẵn sàng trong secure context. Kiểm thử Chrome/Edge Android và ít nhất một browser không có `BarcodeDetector`.

**Gate nghiệm thu đợt B:** test được lost-response, partial response, transient failure, user switch, record mới phát sinh trong lúc sync, nhiều event/gate; không mất hoặc ghi trùng lượt quét.

### Đợt C — P1: hardening server và dữ liệu nội dung

1. Xoá dependency typo `mongdb: "*"` ở root sau khi xác minh root không phải npm workspace và cập nhật lockfile tương ứng. Kiểm tra provenance trước khi xoá; ghi thay đổi vào báo cáo.
2. Chuẩn hoá package manager cho từng app; không để `package-lock.json` và `pnpm-lock.yaml` cùng được coi là nguồn sự thật.
3. Cấu hình `express.json({ limit: ... })`, Helmet/CSP phù hợp, kiểm tra HPP/NoSQL injection theo Express 5 và Mongoose 9. Không thêm middleware theo tên nếu không tương thích; phải có test hoặc bằng chứng request.
4. Validator media URL của event phải là URL HTTPS hợp lệ, có policy domain/CDN hoặc đường upload nội bộ. Loại Picsum/W3Schools khỏi dữ liệu và màn hình production; dùng asset có chủ sở hữu rõ ràng hoặc placeholder cục bộ.
5. Dọn comment/tài liệu stale như `server/src/CHANGES_CLEANUP.md`, comment RBAC mock và hằng DEV không còn dùng. Không xoá lịch sử hữu ích; cập nhật đúng hiện trạng.

### Đợt D — nâng cấp UI/UX có bản sắc

Không bê nguyên theme của shadcn, dashboard template hoặc Figma Make. Không cài nhiều bộ component trùng chức năng. Dùng stack sau:

- **Radix UI Primitives** cho hành vi khó như Dialog, Popover, Dropdown, Tabs và focus management. Đây là lựa chọn chính, triển khai tăng dần; không cài React Aria song song.
- **TanStack Table** cho bảng dữ liệu admin cần sort/filter/pagination. Phần nhìn phải dùng token của dự án.
- **Phosphor Icons** làm một họ icon duy nhất; import theo icon để giữ bundle nhỏ.
- **Motion** chỉ cho chuyển trạng thái có mục đích, tôn trọng `prefers-reduced-motion`.
- Giữ Recharts nếu đang dùng; lazy-load chart và `xlsx` theo màn hình/thao tác để giảm main bundle admin đang khoảng 740 KB.

Xây một lớp token dùng chung hoặc đồng bộ có chủ đích: màu nền/surface/text/border/status, type scale, spacing, radius, shadow, motion. Self-host font có hỗ trợ tiếng Việt và license rõ ràng; không phụ thuộc Google Fonts runtime. Mọi màu trạng thái phải có icon/text, không dựa riêng vào màu.

Art direction:

- **Admin:** “event operations control room” — phân cấp chữ rõ, bảng và timeline là trọng tâm, mật độ vừa/cao, ít card, không dùng hàng 4 KPI card chung chung, không gradient tím/xanh kiểu template.
- **Attendee:** “event ticket/editorial” — nội dung sự kiện, vé và lịch trình dẫn dắt; ảnh có tỉ lệ ổn định; CTA và trạng thái vé rõ; bỏ ảnh placeholder ngẫu nhiên.
- **Scanner:** “field instrument” — tương phản cao, một hành động chính, vùng camera lớn, phản hồi thành công/lỗi/chờ sync nhìn được trong nắng và thao tác một tay; trang trí tối thiểu.

Hoàn thiện focus-visible, keyboard order, label/error liên kết bằng ARIA, loading/empty/error/offline states, touch target tối thiểu 44–48 px. Kiểm tra 375, 768, 1024 và 1440 px; không có horizontal overflow. Chụp screenshot trước/sau cho các màn hình chính để review trực quan.

Sửa cảnh báo Vite ở `client-atten` và `client-scanner` liên quan `__dirname`/JSON import theo API Vite hiện tại. Không giữ scaffold `.figma/make` trong production config nếu không còn dùng.

## 3. Tiêu chí hoàn thành toàn bộ

- `server`: test pass 100%; có test integration cho transaction/idempotency/retry.
- Cả ba client: `npx tsc --noEmit` và `npm run build` pass.
- Main bundle admin giảm có bằng chứng; `xlsx` và màn hình nặng không nằm trong initial chunk.
- Không còn dependency `mongdb`, asset production Picsum/W3Schools, queue QR token trong localStorage hoặc UI DEV ở production.
- Không mất dữ liệu qua lost response, partial sync, transient failure hoặc đổi tài khoản trên máy dùng chung.
- UI có screenshot nghiệm thu ở các breakpoint và checklist keyboard/accessibility.
- Không ghi token, cookie, secret, `.env` hoặc dữ liệu cá nhân vào report.

## 4. Báo cáo bắt buộc

Sau mỗi đợt, cập nhật `.agents/task-board.md`. Cuối cùng tạo file:

`.agents/bao-cao-antigravity/YYYY-MM-DD_HH-mm-hardening-va-ui-ux.md`

Báo cáo phải nêu: phạm vi, file sửa, quyết định kiến trúc, kết quả test/build, số liệu bundle trước/sau, ảnh kiểm chứng UI, rủi ro còn lại, mục chưa làm và lý do. Cập nhật `.agents/bao-cao-antigravity/README.md`. Nếu bị chặn bởi Mongo replica set, thiết bị camera, HTTPS hoặc công cụ GitNexus, ghi `BLOCKED` cùng lệnh lỗi và tiếp tục các phần độc lập; không tự tuyên bố DONE.
