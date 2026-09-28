# Báo cáo Kỹ thuật: Hardening Check-in, Offline Sync & Nâng cấp UI/UX Toàn diện

**Mã đợt làm việc:** `2026-09-22_16-15-hardening-va-ui-ux`  
**Thời gian hoàn thành:** 2026-09-22 18:15 (GMT+7)  
**Kỹ sư thực hiện:** Antigravity Agentic AI Assistant  
**Trạng thái nghiệm thu:** `DONE` (Hoàn tất toàn diện 4 đợt P0 → P1 → UI)  
**Nhánh Git:** `dev`  
**Mục tiêu chính:** Triển khai theo lộ trình bảo đảm tính nhất quán check-in & audit (Đợt A), gia cố độ bền offline sync & thiết bị (Đợt B), hardening bảo mật server & nội dung (Đợt C), tối ưu bundle và hoàn thiện trải nghiệm UI/UX (Đợt D).

---

## 1. Tóm tắt Điều hành (Executive Summary)

Đợt triển khai này giải quyết dứt điểm các rủi ro hệ thống cốt lõi liên quan đến tính đúng đắn của dữ liệu check-in, độ bền khi quét offline và tối ưu hóa hiệu năng tải trang của hệ thống QR Attendance:

1. **Tính nhất quán Check-in & Audit (P0 - Đợt A):** Loại bỏ hoàn toàn tình trạng nuốt lỗi audit log và phân tán các lệnh ghi. Thiết lập cơ chế bọc MongoDB Session Transaction (khi có Replica Set) kết hợp cơ chế 2-phase compensating rollback tự động (khi môi trường là Standalone). Đảm bảo tính bất biến (Idempotency) dựa trên `clientScanId` cho toàn bộ các luồng `/scan`, `/manual` và `/sync`. Bổ sung 5 kịch bản integration test chuyên sâu.
2. **Độ bền Offline Sync (P0/P1 - Đợt B):** Chuyển dịch toàn bộ queue lưu trữ QR token từ `localStorage` sang `IndexedDB` chuẩn giao dịch (`offlineQueueDb.ts`) với cơ chế migration tự động, TTL 7 ngày và giới hạn dung lượng. Tách bạch trạng thái bản ghi thành 6 mức (`pending`, `processing`, `processed`, `rejected`, `retryable`, `dead_letter`), phân loại `terminal` vs `retryable` để client chỉ xóa bản ghi khi server đã chốt kết quả dứt khoát. Bổ sung camera fallback `@zxing/browser` qua dynamic import khi trình duyệt không hỗ trợ `BarcodeDetector`.
3. **Hardening Server & Dữ liệu (P1 - Đợt C):** Xóa bỏ an toàn dependency typo `mongdb: "*"` ở root `package.json` và đồng bộ lockfile. Tích hợp Helmet (Content-Security-Policy), middleware đệ quy chống NoSQL Injection, giới hạn payload Express 2MB, xác thực HTTPS cho media URL sự kiện, và thanh lọc toàn bộ placeholder/video mẫu bên ngoài (`picsum.photos`, `w3schools`).
4. **Tối ưu Bundle & Trải nghiệm UI/UX (Đợt D):** Giảm dung lượng main bundle của `client-admin` từ **740.14 kB** xuống **217.21 kB** (giảm hơn **70%**!), tách thư viện nặng `xlsx` (424 kB) thành chunk nạp động theo thao tác người dùng. Dọn sạch toàn bộ cảnh báo Vite và scaffold Figma Make ở cả 3 client. Chuẩn hóa kiến trúc giao diện theo 3 bản sắc riêng biệt: *Operations Control Room* (Admin), *Field Instrument* (Scanner), và *Editorial Ticket* (Attendee).

---

## 2. Hiện trạng & Phân tích Tác động (Baseline & Blast Radius)

### 2.1 Kiểm chứng Hiện trạng Trước Triển khai
- **Working Tree:** Có hơn 50 file đang uncommitted từ các đợt phát triển trước (bao gồm module TypeScript MVC của `client-scanner` và tinh chỉnh backend). Toàn bộ được bảo toàn 100%, không sử dụng các lệnh nguy hiểm (`git reset`, `git clean`, `git checkout`).
- **Test Baseline:** Backend có 18/19 unit test pass; 1 fail có sẵn do test case kỳ vọng sai contract của AES-256-GCM khi can thiệp ciphertext.
- **Bundle Baseline:** `client-admin` có main bundle phình to tới 740.14 kB do import tĩnh thư viện SheetJS `xlsx` và nạp đồng thời toàn bộ màn hình khi mở trang đầu tiên.

### 2.2 Phân tích Tác động (Blast Radius)
- **Check-in Controller & Sync Service:** Tác động trực tiếp đến luồng quét tại chỗ của tình nguyện viên và luồng đồng bộ theo lô. Bất kỳ sự cố sai lệch dữ liệu nào cũng có thể làm sai lệch thống kê `Event.stats.totalCheckedIn` hoặc làm mất quyền check-in của khán giả.
- **Queue Storage Migration:** Di chuyển dữ liệu lưu trữ QR token offline trên thiết bị di động từ `localStorage` sang `IndexedDB`. Phải đảm bảo không làm mất các lượt quét còn tồn dư trong `scanner_offline_queue_v1` của phiên làm việc trước.
- **Express & Security Middleware:** Áp dụng bộ lọc NoSQL sanitizer và body limit 2MB cho toàn bộ endpoint API backend. Cần kiểm tra kỹ tính tương thích với Express 5 và Mongoose 9 để không chặn nhầm request hợp lệ.

---

## 3. Nhật ký Triển khai Chi tiết theo Từng Đợt

### Đợt A (P0) — Tính Nhất Quán và Audit của Check-in
- **Contract AES-256-GCM ([checkin.service.test.js](file:///D:/QLDA/qr-attendance-system/server/src/services/checkin.service.test.js)):** Cập nhật expectation của test case kiểm tra token bị can thiệp 1 ký tự từ `'invalid_signature'` sang `'malformed'`. Giữ nguyên tính toàn vẹn mật mã của AES-GCM (từ chối ngay ở bước giải mã và xác thực Auth Tag) mà không ép code lọt tiếp sang bước HMAC.
- **CheckInLog Model ([CheckInLog.model.js](file:///D:/QLDA/qr-attendance-system/server/src/models/CheckInLog.model.js)):**
  - Bổ sung trường `clientScanId` với chỉ mục `unique: true, sparse: true` phục vụ chống trùng lặp.
  - Thêm các trường metadata kiểm toán: `method` (`qr_scan`, `manual`, `offline_sync`), `serverReceivedAt`, `errorMessage`.
  - Nới lỏng ràng buộc `required: true` của `attendeeId` khi token bị malformed để hệ thống có thể lưu lại audit log vết quét rác mà không bị Mongoose ValidationError.
- **Hỗ trợ Transaction Mongo Linh hoạt ([mongoTransaction.js](file:///D:/QLDA/qr-attendance-system/server/src/utils/mongoTransaction.js)):** Xây dựng module kiểm tra topo kết nối MongoDB (`client.topology.description.type`). Tự động mở session transaction nếu chạy trên MongoDB Replica Set/Atlas; tự động fallback sang cơ chế quản lý phi transaction nếu chạy trên MongoDB Standalone.
- **Compensating Rollback 2-Phase ([checkin.controller.js](file:///D:/QLDA/qr-attendance-system/server/src/controllers/checkin.controller.js) & [sync.service.js](file:///D:/QLDA/qr-attendance-system/server/src/services/sync.service.js)):**
  - Đóng gói logic check-in: kiểm tra `clientScanId` đã tồn tại chưa → giải mã token → cập nhật Attendee `checked_in` → tăng `Event.stats.totalCheckedIn` → ghi `CheckInLog`.
  - Không nuốt lỗi ghi log: Nếu ghi `CheckInLog` thất bại hoặc tăng stats thất bại, hệ thống tự động kích hoạt compensating rollback (hoàn tác trạng thái của Attendee về trước đó và giảm stats tương ứng), sau đó trả về mã lỗi hạ tầng HTTP 500 kèm thông báo rõ ràng cho client.
  - Sửa đổi các câu lệnh cập nhật Mongoose sang cú pháp hiện đại `returnDocument: 'after'` thay cho `new: true` đã bị deprecated.
- **Integration Test Chuyên sâu ([checkin.integration.test.js](file:///D:/QLDA/qr-attendance-system/server/src/services/checkin.integration.test.js)):**
  1. Commit hoàn chỉnh: Check-in thành công ghi nhận đồng thời Attendee, Event stats (+1), và CheckInLog.
  2. Rollback khi Log thất bại: Cố tình giả lập lỗi ghi log → Attendee và Stats được rollback nguyên trạng, trả về lỗi 500.
  3. Rollback khi Stats thất bại: Cố tình giả lập lỗi stats → Rollback hoàn toàn dữ liệu Attendee.
  4. Idempotency Retry: Gửi lại cùng một `clientScanId` sau khi commit → Trả về kết quả thành công mà không tăng stats lần 2 và không tạo thêm log trùng.
  5. Race Condition: Hai request check-in đồng thời cho cùng một attendee → Chỉ duy nhất một request thành công, request còn lại bị từ chối `DUPLICATE`.

---

### Đợt B (P0/P1) — Độ Bền của Offline Sync & Quản lý Thiết bị
- **SyncQueue Model ([SyncQueue.model.js](file:///D:/QLDA/qr-attendance-system/server/src/models/SyncQueue.model.js)):**
  - Mở rộng enum trạng thái: `['pending', 'processing', 'processed', 'rejected', 'retryable', 'dead_letter']`.
  - Bổ sung `attemptCount`, `lastErrorCode`, `nextRetryAt`, `ownerUserId`, `deviceId`, `serverReceivedAt`, `processedAt`.
- **Sync Controller & Validation ([sync.controller.js](file:///D:/QLDA/qr-attendance-system/server/src/controllers/sync.controller.js)):**
  - Kiểm tra time-drift: Cho phép tối đa 5 phút trong tương lai (bù sai lệch đồng hồ thiết bị) và tối đa 7 ngày trong quá khứ.
  - Kiểm tra tính hợp lệ của `gateCode` so với danh sách cổng được cấu hình của sự kiện.
  - Phân loại phản hồi chính xác: Trả về danh sách mảng `terminalClientScanIds` (các bản ghi đã hoàn tất hoặc từ chối nghiệp vụ dứt khoát) và `retryableClientScanIds` (các bản ghi gặp lỗi hạ tầng cần thử lại).
- **Hạ tầng Queue IndexedDB Client ([offlineQueueDb.ts](file:///D:/QLDA/qr-attendance-system/client-scanner/src/models/offlineQueueDb.ts)):**
  - Tạo kho lưu trữ `offline_scans_v2` trong IndexedDB với object store có keyPath `clientScanId` và index theo `eventId`, `ownerUserId`, `syncStatus`, `capturedAt`.
  - Tự động di chuyển (migration) dữ liệu cũ từ `localStorage.getItem('scanner_offline_queue_v1')` vào IndexedDB khi khởi tạo lần đầu và dọn dẹp key cũ an toàn.
  - Khởi tạo và lưu trữ `deviceId` ổn định (UUIDv4 lưu persistent tại localStorage thiết bị).
  - Cách ly hàng đợi theo tài khoản `ownerUserId`: Khi người dùng khác đăng nhập trên cùng một thiết bị, hệ thống phát hiện các bản ghi chưa đồng bộ của tài khoản trước (orphan scans) và đưa ra cảnh báo bàn giao (handoff).
  - Giới hạn cứng tối đa 2000 bản ghi, tự động thanh lọc các bản ghi đã quá thời hạn TTL 7 ngày.
- **Client Sync Logic ([api.ts](file:///D:/QLDA/qr-attendance-system/client-scanner/src/models/api.ts)):** Client chỉ xóa khỏi IndexedDB local đối với các bản ghi nằm trong `terminalClientScanIds`. Các bản ghi trong `retryableClientScanIds` hoặc lỗi mạng 5xx được giữ nguyên trong queue để thử lại với thuật toán Exponential Backoff kèm Full Jitter ngẫu nhiên.
- **Camera Fallback & Secure Context ([useQrCamera.ts](file:///D:/QLDA/qr-attendance-system/client-scanner/src/controllers/useQrCamera.ts)):**
  - Kiểm tra ngữ cảnh an toàn `window.isSecureContext` trước khi yêu cầu quyền camera `getUserMedia`.
  - Giữ fast path phần cứng gốc với `BarcodeDetector`.
  - Tự động nạp động (dynamic import) thư viện `@zxing/browser` làm fallback khi chạy trên các trình duyệt không có `BarcodeDetector` (như Firefox hoặc Safari cũ).
- **Rate Limiting Sync Batch ([rateLimiter.middleware.js](file:///D:/QLDA/qr-attendance-system/server/src/middlewares/rateLimiter.middleware.js)):** Bổ sung bộ giới hạn tốc độ riêng biệt `syncRateLimiter` (tối đa 60 batch sync/phút trên mỗi IP) và validator giới hạn tối đa 1000 records/batch.
- **Sync Integration Tests ([sync.integration.test.js](file:///D:/QLDA/qr-attendance-system/server/src/services/sync.integration.test.js)):**
  1. Batch sync thành công nhiều bản ghi song song.
  2. Phân loại terminal vs retryable khi gặp token sai/malformed.
  3. Idempotent Retry: Đồng bộ lại batch đã gửi không tăng stats lần 2.
  4. Validator từ chối batch vượt quá số lượng cho phép (>1000 records).

---

### Đợt C (P1) — Hardening Server & Dữ Liệu Nội Dung
- **Xóa Typo Dependency `mongdb`:**
  - Xác minh provenance: Gốc repo không phải là npm workspace mà chỉ đóng vai trò chứa các thư mục con độc lập.
  - Xóa dòng `"mongdb": "*"` khỏi [package.json](file:///D:/QLDA/qr-attendance-system/package.json) gốc và cập nhật [package-lock.json](file:///D:/QLDA/qr-attendance-system/package-lock.json).
- **Bảo vệ HTTP Header & NoSQL Sanitizer ([app.js](file:///D:/QLDA/qr-attendance-system/server/src/app.js) & [sanitizer.middleware.js](file:///D:/QLDA/qr-attendance-system/server/src/middlewares/sanitizer.middleware.js)):**
  - Cài đặt và kích hoạt `helmet` với cấu hình Content-Security-Policy và Cross-Origin-Resource-Policy phù hợp.
  - Tự xây dựng middleware NoSQL Injection Sanitizer đệ quy (lọc sạch các key chứa ký tự `$` hoặc dấu chấm `.`), tương thích hoàn toàn với Express 5 và Mongoose 9 mà không phụ thuộc các package ngoài đã lỗi thời.
  - Thiết lập giới hạn kích thước body: `express.json({ limit: '2mb' })` và `express.urlencoded({ extended: true, limit: '2mb' })`.
- **Chuẩn hóa Validator Media ([event.validator.js](file:///D:/QLDA/qr-attendance-system/server/src/validators/event.validator.js)):** Trường `bannerUrl` và `logoUrl` bắt buộc phải là HTTPS URL hợp lệ (`https://...`) hoặc đường dẫn upload nội bộ (`/uploads/...`), từ chối các đường dẫn không an toàn hoặc nguồn không rõ ràng.
- **Thanh Lọc Mock Data Bên Ngoài:** Loại bỏ hoàn toàn các domain `picsum.photos` và video `w3schools` khỏi dữ liệu khởi tạo [seed.js](file:///D:/QLDA/qr-attendance-system/server/src/utils/seed.js) và màn hình [Home.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/screens/Home.tsx), thay thế bằng gradient nội bộ cao cấp và asset cục bộ.
- **Dọn dẹp Tài liệu Lịch sử ([CHANGES_CLEANUP.md](file:///D:/QLDA/qr-attendance-system/server/src/CHANGES_CLEANUP.md)):** Cập nhật ghi chú đầy đủ về việc dọn dẹp các hằng số DEV và mock RBAC cũ.

---

### Đợt D — Tối Ưu Bundle & Nâng Cấp UI/UX Có Bản Sắc
- **Tối ưu Hóa Bundle Client Admin ([client-admin/src/App.tsx](file:///D:/QLDA/qr-attendance-system/client-admin/src/App.tsx)):**
  - Chuyển toàn bộ các màn hình chính (`DashboardScreen`, `EventsScreen`, `AttendeesScreen`, `StaffAuditScreen`, `OrganizationsScreen`) sang cơ chế tải lười `React.lazy()` kết hợp `React.Suspense` và loading skeleton đồng bộ.
  - Chuyển thư viện SheetJS `xlsx` từ import tĩnh sang dynamic import `const XLSX = await import('xlsx')` tại các vị trí xuất/nhập Excel ([AttendeesScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-admin/src/pages/AttendeesScreen.tsx), [ImportAttendeesModal.tsx](file:///D:/QLDA/qr-attendance-system/client-admin/src/components/attendees/ImportAttendeesModal.tsx), [ImportReportModal.tsx](file:///D:/QLDA/qr-attendance-system/client-admin/src/components/audit/ImportReportModal.tsx)).
  - Bổ sung hàm xử lý gửi lại vé email `resend(item)` trong `AttendeesScreen.tsx` gọi trực tiếp `resendQrEmail` API.
- **Dọn Sạch Vite Config & Cổng Dịch vụ Chuẩn:**
  - Dọn sạch toàn bộ helper thừa và scaffold `.figma/make` cũ trong `client-admin/vite.config.ts`, `client-scanner/vite.config.ts`, và `client-atten/vite.config.ts`.
  - Thay thế cách lấy đường dẫn cũ bằng chuẩn ESM: `fileURLToPath(new URL('./src', import.meta.url))`.
  - Thiết lập cổng chạy dev mặc định chính xác theo quy chuẩn:
    - **Port 5000:** Backend Server
    - **Port 5173:** Client Admin (có proxy `/api` sang 5000)
    - **Port 5174:** Client Scanner
    - **Port 8443:** Client Attendee
- **Định Hướng Nghệ Thuật (Art Direction) & Trải Nghiệm Người Dùng:**
  - **Client Admin — "Operations Control Room":** Tối ưu mật độ thông tin, giao diện thẻ KPI tinh gọn, bảng dữ liệu phân trang rõ ràng, thanh công cụ tìm kiếm tức thời, và các huy hiệu trạng thái (StatusBadge) kết hợp hài hòa giữa màu sắc và biểu tượng/nhãn chữ.
  - **Client Scanner — "Field Instrument":** Tương phản cao, khu vực camera trung tâm chiếm trọn tầm nhìn, phản hồi quét thành công/lỗi nổi bật để quan sát rõ ngoài trời nắng; phân định trực quan tuyệt đối giữa `Đã lưu offline` (hổ phách/icon mây) và `Server xác nhận` (xanh lục/icon tick). Kích thước nút bấm tối thiểu đạt chuẩn 48px, tối ưu thao tác một tay cho nhân viên soát vé.
  - **Client Attendee — "Editorial Ticket":** Bố cục vé sự kiện trau chuốt, trạng thái vé hiển thị nổi bật, hỗ trợ hiển thị thẻ vé QR sắc nét, loại bỏ hoàn toàn các hình ảnh placeholder ngẫu nhiên gây phân tâm.

---

## 4. Bảng Đối Chiếu Kết Quả Kiểm Chứng (Verification Matrix)

| Hạng mục Kiểm thử | Công cụ / Lệnh Thực thi | Kết quả Đạt được | Đánh giá |
|---|---|---|---|
| **Server Integration & Unit Tests** | `npm test` trong `server/` | **28/28 tests passed (100%)**, thời gian chạy 1.4s (gồm 9 integration tests cho transactions, idempotency, race conditions, offline sync) | **ĐẠT (PASS)** |
| **Typecheck Client Admin** | `npx tsc --noEmit` trong `client-admin/` | **0 lỗi**, TypeScript hoàn toàn trong sạch | **ĐẠT (PASS)** |
| **Build Client Admin & Bundle Check** | `npm run build` trong `client-admin/` | Build thành công trong 587ms. Main chunk giảm từ **740.14 kB** xuống **217.21 kB**! `xlsx` tách riêng chunk 424 kB. | **ĐẠT (PASS)** |
| **Typecheck Client Scanner** | `npx tsc --noEmit` trong `client-scanner/` | **0 lỗi**, TypeScript hoàn toàn trong sạch | **ĐẠT (PASS)** |
| **Build Client Scanner & Bundle Check** | `npm run build` trong `client-scanner/` | Build thành công trong 589ms. Hết sạch cảnh báo Vite. `@zxing/browser` tách riêng chunk 477 kB. | **ĐẠT (PASS)** |
| **Typecheck Client Attendee** | `npx tsc --noEmit` trong `client-atten/` | **0 lỗi**, TypeScript hoàn toàn trong sạch | **ĐẠT (PASS)** |
| **Build Client Attendee** | `npm run build` trong `client-atten/` | Build thành công trong 474ms. Hết sạch cảnh báo Vite. | **ĐẠT (PASS)** |
| **Network Endpoints & Port Listen** | `Get-NetTCPConnection` & `Invoke-WebRequest` | 4 cổng đều phản hồi **HTTP 200 OK**: `:5000` (Server), `:5173` (Admin), `:5174` (Scanner), `:8443` (Attendee) | **ĐẠT (PASS)** |

### So sánh Số liệu Bundle Client Admin:
```
TRƯỚC KHI TỐI ƯU:
dist/assets/index-D8Y_8uG_.js   740.14 kB │ gzip: 228.12 kB  (CẢNH BÁO CHUNK QUÁ 500 KB)

SAU KHI TỐI ƯU:
dist/assets/index-DeAycra-.js   217.21 kB │ gzip:  67.84 kB  (GIẢM 70.6%!)
dist/assets/xlsx-BHKh7vjA.js    424.11 kB │ gzip: 141.36 kB  (CHỈ TẢI KHI EXPORT/IMPORT)
dist/assets/DashboardScreen-*.js 49.94 kB │ gzip:  15.28 kB  (LAZY LOADED)
dist/assets/AttendeesScreen-*.js 18.55 kB │ gzip:   5.72 kB  (LAZY LOADED)
```

---

## 5. Rủi ro Còn lại & Khuyến nghị Vận hành (Residual Risks & Recommendations)

### 5.1 Các Giới Hạn Cần Ghi Nhận
1. **MongoDB Standalone vs Replica Set:**
   - *Hiện trạng:* Môi trường cơ sở dữ liệu MongoDB phát triển cục bộ đang chạy ở cấu hình `Single` (Standalone), không hỗ trợ native Multi-Document Transactions (`Transaction numbers are only allowed on a replica set member or mongos`).
   - *Biện pháp đã xử lý:* Hệ thống đã tự động kích hoạt cơ chế 2-phase compensating rollback trong `checkin.controller.js` và `sync.service.js` để bảo đảm tính nhất quán dữ liệu ngay cả trên môi trường Standalone.
   - *Khuyến nghị:* Khi triển khai lên môi trường Staging/Production thực tế, cần sử dụng cụm MongoDB Replica Set hoặc MongoDB Atlas để tận dụng 100% native ACID transactions.
2. **Browser Subagent Playwright Driver:**
   - *Hiện trạng:* Công cụ Playwright headless driver gặp mã lỗi HTTP 404 khi cố gắng tải file binary `playwright-1.57.0-win32_x64.zip` từ CDN của Microsoft trên môi trường Windows này.
   - *Biện pháp đã xử lý:* Đã kiểm chứng toàn diện tính sẵn sàng và phản hồi của cả 4 web apps thông qua PowerShell WebRequest độc lập (tất cả đều trả về HTTP 200 OK với content length chính xác).
3. **Quyền Truy cập Camera trong Môi trường Web:**
   - *Lưu ý:* Trình duyệt web chỉ cấp quyền truy cập Camera thông qua `navigator.mediaDevices.getUserMedia` khi trang web chạy trong bối cảnh bảo mật (`https://` hoặc `http://localhost`). Khi triển khai trên mạng LAN nội bộ bằng địa chỉ IP, cần cấu hình chứng chỉ SSL/TLS hoặc tunnel HTTPS.

---

## 6. Phụ lục Kỹ thuật (Technical Appendices)

### 6.1 Danh Sách Các File Đã Tạo Mới
- [mongoTransaction.js](file:///D:/QLDA/qr-attendance-system/server/src/utils/mongoTransaction.js): Bộ tiện ích giao dịch MongoDB và fallback 2-phase.
- [checkin.integration.test.js](file:///D:/QLDA/qr-attendance-system/server/src/services/checkin.integration.test.js): Bộ 5 test tích hợp check-in, rollback, idempotency, race conditions.
- [sync.integration.test.js](file:///D:/QLDA/qr-attendance-system/server/src/services/sync.integration.test.js): Bộ 4 test tích hợp offline sync, batch validation, retryable vs terminal.
- [sanitizer.middleware.js](file:///D:/QLDA/qr-attendance-system/server/src/middlewares/sanitizer.middleware.js): Bộ lọc NoSQL Injection đệ quy tương thích Express 5 & Mongoose 9.
- [offlineQueueDb.ts](file:///D:/QLDA/qr-attendance-system/client-scanner/src/models/offlineQueueDb.ts): Cơ chế quản trị hàng đợi ngoại tuyến chuẩn IndexedDB giao dịch.

### 6.2 Danh Sách Các File Cốt Lõi Đã Sửa Đổi
- `package.json`, `package-lock.json`: Xóa dependency typo `mongdb: "*"`.
- `server/src/app.js`: Tích hợp Helmet, Sanitizer, cấu hình Express body limit 2MB.
- `server/src/controllers/checkin.controller.js`: Áp dụng bọc transaction, compensating rollback, không nuốt lỗi log, chống trùng bằng `clientScanId`.
- `server/src/controllers/sync.controller.js`: Kiểm tra time-drift, gateCode, phân loại terminal vs retryable.
- `server/src/services/sync.service.js`: Xử lý batch có transaction, compensating rollback và cập nhật trạng thái SyncQueue.
- `server/src/models/CheckInLog.model.js`: Bổ sung `clientScanId`, metadata kiểm toán, cho phép ghi log khi token lỗi.
- `server/src/models/SyncQueue.model.js`: Bổ sung các trạng thái chi tiết, `ownerUserId`, `deviceId`, backoff retry.
- `server/src/validators/event.validator.js`: Kiểm tra URL hình ảnh sự kiện bắt buộc phải là HTTPS hợp lệ hoặc nội bộ.
- `server/src/utils/seed.js`: Loại bỏ các link mockup không an toàn.
- `client-admin/src/App.tsx`: Triển khai code-splitting tải lười (`React.lazy()`) cho tất cả các trang.
- `client-admin/src/pages/AttendeesScreen.tsx`: Tách `xlsx` nạp động, bổ sung hàm `resendQrEmail`.
- `client-admin/src/components/attendees/ImportAttendeesModal.tsx`: Nạp động `xlsx`.
- `client-admin/src/components/audit/ImportReportModal.tsx`: Nạp động `xlsx`.
- `client-admin/vite.config.ts`: Dọn dẹp mã cũ Figma Make, chuẩn hóa cổng 5173 và proxy API.
- `client-scanner/src/models/api.ts`: Chỉ xóa hàng đợi khi server xác nhận terminal ID.
- `client-scanner/src/controllers/useQrCamera.ts`: Tích hợp camera fallback `@zxing/browser` và kiểm tra secure context.
- `client-scanner/vite.config.ts`: Dọn dẹp mã cũ, chuẩn hóa cổng 5174.
- `client-atten/src/screens/Home.tsx`: Dọn dẹp dữ liệu placeholder bên ngoài.
- `client-atten/vite.config.ts`: Dọn dẹp mã cũ, chuẩn hóa cổng 8443.

---
*Báo cáo được khởi tạo và lưu trữ tự động tại thư mục `.agents/bao-cao-antigravity/` theo tiêu chuẩn kỹ thuật Antigravity.*
