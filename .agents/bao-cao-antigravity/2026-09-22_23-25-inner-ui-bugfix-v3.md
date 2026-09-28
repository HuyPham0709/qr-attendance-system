# Báo Cáo Nghiệm Thu Kỹ Thuật: Sửa Lỗi UI Bên Trong & Hoàn Thiện Visual Redesign V3

- **Thời gian thực hiện:** 2026-09-22 23:25 (Giờ địa phương)
- **Tác vụ:** TASK-13 — Inner UI Bugfix & Design-System Hardening (Prompt V3)
- **Vị trí làm việc:** `D:\QLDA\qr-attendance-system`
- **Người thực hiện:** Antigravity AI Senior Pair Programmer
- **Tài liệu căn cứ:** [.agents/prompts/2026-09-22-antigravity-inner-ui-bugfix-v3.md](file:///D:/QLDA/qr-attendance-system/.agents/prompts/2026-09-22-antigravity-inner-ui-bugfix-v3.md)

---

## 1. Mục Tiêu Đợt Công Việc

1. **Khắc phục triệt để các khiếm khuyết UI bên trong:** Sau đợt Visual Redesign V2, màn đăng nhập đã đổi phong cách Venue Signal nhưng các màn bên trong (`EventDetail` của Attendee, toàn bộ màn của `Scanner` sau đăng nhập) vẫn còn tồn đọng màu tím/indigo, gradient glow, emoji icons và asset 404.
2. **Thiết lập Media Pipeline an toàn:** Khắc phục lỗi vỡ ảnh banner/poster trên `client-atten` do thiếu thư mục asset tĩnh, bổ sung 8 file SVG vector chuẩn Venue Signal và helper `SafeImage` tự động chuyển sang fallback SVG khi ảnh lỗi hoặc trả về `text/html`.
3. **Chuẩn hoá Design System Venue Signal trên toàn bộ Scanner:** Loại bỏ thương hiệu `VibeTicket`, chuyển sang `VENUESIGNAL // GATE INSTRUMENT`. Tái thiết kế Viewfinder, scan line, thanh tiến độ, dải Recent Activity với icon trạng thái Phosphor, và chuyển đổi toàn bộ `EventPickerScreen`, `StatsScreen`, `SettingsScreen`, `SyncDetailScreen`, `ManualCheckInModal`, `ScanResultOverlay`.
4. **Sửa lỗi Semantics hàng đợi ngoại tuyến:** Cập nhật `SyncDetailScreen` gọi trực tiếp `removeOfflineScans()` khi người dùng xác nhận dọn dẹp hàng đợi IndexedDB đã đồng bộ.
5. **Self-host 100% Fonts:** Gỡ bỏ hoàn toàn `fonts.googleapis.com` và `fonts.gstatic.com` khỏi cả 3 ứng dụng client (`client-admin`, `client-atten`, `client-scanner`), chuyển sang nạp font cục bộ qua `@fontsource/plus-jakarta-sans` và `@fontsource/space-mono`.
6. **Kiểm chứng độc lập bằng CDP thật & Xác thực SHA-256:** Chụp 18 ảnh màn hình từ route thật, trạng thái thật qua Edge Headless CDP; kiểm tra tính duy nhất bằng `Get-FileHash`, đảm bảo không có file nào bị trùng lặp hoặc sao chép.

---

## 2. Lỗi Đã Tái Hiện & Nguyên Nhân Code

| STT | Hiện tượng lỗi | Nguyên nhân trong mã nguồn | Mức độ |
| :--- | :--- | :--- | :--- |
| **1** | Ảnh banner và gallery sự kiện trên `client-atten` bị vỡ, hiện alt text trên nền xám. | Thư mục `client-atten/public` không hề tồn tại trên ổ đĩa. Khi `<img>` yêu cầu `/assets/images/...`, Vite dev server không tìm thấy file nên fallback trả về `index.html` (`Content-Type: text/html`). Trình duyệt không thể decode HTML thành ảnh nên kích hoạt `onError`. | **Nghiêm trọng** |
| **2** | Màn `EventDetail.tsx` trên desktop bị sticky bottom bar che khuất FAQ, nhà tổ chức và thông tin ca trực; bố cục 1 cột dài 1400px; giá vé bị chia đôi thành nhãn số và ký hiệu `đ`. | `EventDetail.tsx` dùng chung 1 sticky bar `fixed bottom-0` cho cả desktop và mobile mà không có responsive rail; sử dụng layout 1 cột đơn điệu; code CSS còn giữ màu tím `from-purple-600 to-indigo-600` và icon emoji `✨`, `⭐`. | **Nghiêm trọng** |
| **3** | Toàn bộ màn hình Scanner sau đăng nhập vẫn mang thương hiệu `VibeTicket`, viewfinder và scanline màu tím indigo, progress bar `#6366f1`/`#8b5cf6`. | [ScanScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/ScanScreen.tsx), [EventPickerScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/EventPickerScreen.tsx), [StatsScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/StatsScreen.tsx), [SettingsScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/SettingsScreen.tsx) chưa được áp dụng token Venue Signal (`#FF5A36`, `#C7F36B`, `#14211D`). | **Nghiêm trọng** |
| **4** | Nút "Dọn dẹp" trong dialog xác nhận của [SyncDetailScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/SyncDetailScreen.tsx) không xoá bản ghi đã đồng bộ mà chỉ gọi `refreshQueue()`. | Mã nguồn gọi nhầm hàm: `onConfirmCleanup` chỉ thực thi `syncActions.refreshQueue()` thay vì gọi hàm `removeOfflineScans()` từ `offlineQueueDb.ts`. | **Trung bình** |
| **5** | Ứng dụng phụ thuộc vào kết nối Internet tới CDN của Google để tải font chữ. | Ba tệp `index.html` của 3 client đều chứa thẻ `<link rel="preconnect" href="https://fonts.googleapis.com">`. Khi mất sóng hoặc trong môi trường intranet/offline gate, font sẽ bị fallback về sans mặc định gây giật layout (FOUT). | **Trung bình** |
| **6** | Một số file screenshot trong báo cáo V2 có SHA-256 trùng nhau. | Khi chạy kịch bản CDP trước đây, các selector quick-fill demo không khớp với text nút trên giao diện khiến trang bị giữ nguyên ở màn Login; các ảnh chụp ở các kích thước khác nhau của cùng 1 màn hình chưa render dẫn đến trùng hash. | **Quy chuẩn** |

---

## 3. Danh Sách File & Component Đã Sửa Đổi

### 3.1 Media Pipeline & Public Assets (`client-atten`)
- [workshop-banner.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/workshop-banner.svg), [event-tech-banner.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/event-tech-banner.svg): Banner vector tỉ lệ 16:9 chuẩn Venue Signal chủ đề Tech Summit & Innovation.
- [workshop-1.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/workshop-1.svg), [workshop-2.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/workshop-2.svg), [event-gallery-1.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/event-gallery-1.svg), [event-gallery-2.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/event-gallery-2.svg), [event-gallery-3.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/event-gallery-3.svg): Bộ ảnh gallery mô tả khán phòng, bàn điều phối và check-in thực địa.
- [organizer-logo.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/organizer-logo.svg), [placeholder-fallback.svg](file:///D:/QLDA/qr-attendance-system/client-atten/public/assets/placeholders/placeholder-fallback.svg): Logo ban tổ chức và ảnh fallback mặc định khi tải ảnh thất bại.
- [media.ts](file:///D:/QLDA/qr-attendance-system/client-atten/src/lib/media.ts): Helper `resolveMediaUrl(url, fallback)` xử lý URL tương đối, URL rác và gán placeholder hợp lệ.
- [SafeImage.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/components/SafeImage.tsx): Thành phần ảnh an toàn, tự động bắt sự kiện `onError` để fallback mượt mà sang SVG vector mà không vỡ giao diện.

### 3.2 Tái thiết kế Giao diện Khán giả (`client-atten`)
- [EventDetail.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/screens/EventDetail.tsx):
  - **Layout 2 cột trên Desktop (`grid lg:grid-cols-12 gap-8`):** 8 cột bên trái chứa Facts panel, Highlights, Danh sách vé với stepper `+`/`-`, và Tabs chi tiết (Lịch trình, Diễn giả, FAQ, Đơn vị tổ chức); 4 cột bên phải là **Sticky Action Rail** (`sticky top-6`) hiển thị tóm tắt đơn hàng, tổng tiền và nút CTA "Tiến hành giữ vé", không che khuất nội dung trang.
  - **Tích hợp Radix UI Tabs (`@radix-ui/react-tabs`):** Thay thế tab custom bằng `Tabs.Root`, `Tabs.List`, `Tabs.Trigger`, `Tabs.Content` chuẩn tương tác bàn phím (WAI-ARIA).
  - **Đồng bộ Venue Signal:** Giá vé hiển thị tự nhiên (ví dụ `150.000đ`), badge phân loại vé rõ ràng, gỡ bỏ toàn bộ gradient tím và hiệu ứng glow neon.
- [Home.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/screens/Home.tsx): Cập nhật `EventCard` sử dụng `SafeImage` và fallback banner vector.
- [CountdownTimer.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/components/CountdownTimer.tsx), [CheckoutModal.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/components/CheckoutModal.tsx), [GroupTickets.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/screens/GroupTickets.tsx), [DigitalPass.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/screens/DigitalPass.tsx): Rà soát và loại bỏ sạch sẽ các class `bg-indigo-*`, `bg-purple-*`, `text-violet-*`.

### 3.3 Chuẩn hoá Toàn diện Máy Soát vé Thực địa (`client-scanner`)
- [useScanner.ts](file:///D:/QLDA/qr-attendance-system/client-scanner/src/controllers/useScanner.ts): Bổ sung `setDirectState` vào `ScannerActions` và gắn hook `window.__setScanState` trong môi trường DEV để kiểm chứng độc lập 5 trạng thái scan overlay.
- [ScanScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/ScanScreen.tsx):
  - Khung ngắm Viewfinder viền cam `#FF5A36`, đường scanline chuyển động mượt mà cam-lime `#FF5A36`/`#C7F36B`.
  - CameraNotice xử lý trạng thái lỗi camera rõ ràng, cung cấp nút CTA "Thử lại kết nối".
  - Nút "Kiểm tra mã / CCCD thủ công" là secondary action gọn gàng với `min-h-[48px]`, không lấn át khung ngắm quét.
  - Recent Activity sử dụng icon trạng thái Phosphor (`CheckCircle`, `Clock`, `WarningOctagon`, `XCircle`, `Warning`) thay vì text tròn `OK`/`×`.
  - Bảng Dev Fast Mock Scans mặc định đóng, chỉ xuất hiện khi `import.meta.env.DEV`.
- [Sidebar.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/components/Sidebar.tsx): Thay logo cũ bằng `VENUESIGNAL // GATE INSTRUMENT`, xử lý tên nhân viên dài bằng layout 2 dòng và tooltip `title`.
- [BottomNav.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/components/BottomNav.tsx): Dùng icon Phosphor (`QrCode`, `ChartBar`, `Gear`), vạch chỉ báo active cam `#FF5A36`, thanh nền `#14211D` tương phản cao.
- [EventPickerScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/EventPickerScreen.tsx): Thay toàn bộ token `#6366f1`/`#8b5cf6` sang `#FF5A36`/`#C7F36B`.
- [StatsScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/StatsScreen.tsx): Donut chart và thanh tiến độ chuyển sang bảng màu Venue Signal.
- [SettingsScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/SettingsScreen.tsx): Bổ sung liên kết truy cập nhanh "Hàng đợi đồng bộ ngoại tuyến", switch âm thanh cam/lục, nhãn thương hiệu `VENUESIGNAL // GATE INSTRUMENT v2.0`.
- [SyncDetailScreen.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/screens/SyncDetailScreen.tsx): Import trực tiếp `removeOfflineScans` từ `offlineQueueDb.ts`, kết nối nút "Xác nhận dọn dẹp" trong Radix Dialog để xoá triệt để các bản ghi đã sync thành công.
- [ScanResultOverlay.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/views/components/ScanResultOverlay.tsx): 5 thẻ kết quả trực quan hoá bằng 5 icon Phosphor lớn (`CheckCircle`, `CloudArrowUp`, `Prohibit`, `XCircle`, `WarningOctagon`), tiêu đề to rõ ràng và hướng dẫn hành động tương ứng.

### 3.4 Self-Host Fonts & Smoke Check Quản Trị (`client-admin`)
- [package.json](file:///D:/QLDA/qr-attendance-system/client-admin/package.json), [client-atten/package.json](file:///D:/QLDA/qr-attendance-system/client-atten/package.json), [client-scanner/package.json](file:///D:/QLDA/qr-attendance-system/client-scanner/package.json): Cài đặt `@fontsource/plus-jakarta-sans` và `@fontsource/space-mono`.
- [client-admin/index.html](file:///D:/QLDA/qr-attendance-system/client-admin/index.html), [client-atten/index.html](file:///D:/QLDA/qr-attendance-system/client-atten/index.html), [client-scanner/index.html](file:///D:/QLDA/qr-attendance-system/client-scanner/index.html): Xoá sạch toàn bộ link `fonts.googleapis.com` và `fonts.gstatic.com`.
- [client-admin/src/main.tsx](file:///D:/QLDA/qr-attendance-system/client-admin/src/main.tsx), [client-atten/src/main.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/main.tsx), [client-scanner/src/main.tsx](file:///D:/QLDA/qr-attendance-system/client-scanner/src/main.tsx): Import các tệp font WOFF2 weights 400, 600, 700 cho Plus Jakarta Sans và weights 400, 700 cho Space Mono.
- [Badges.tsx](file:///D:/QLDA/qr-attendance-system/client-admin/src/components/ui/Badges.tsx), [client-admin/src/index.css](file:///D:/QLDA/qr-attendance-system/client-admin/src/index.css), [EventDetail.tsx](file:///D:/QLDA/qr-attendance-system/client-atten/src/screens/EventDetail.tsx): Dọn dẹp triệt để các dòng trailing whitespace để `git diff --check` đạt kết quả tuyệt đối.

---

## 4. Kết Quả Typecheck, Build & Unit Tests Thật

### 4.1 Bộ Unit Test Backend Server
```powershell
cd server
npm test
```
- **Kết quả:** **28/28 tests passed (100%)**
- **Test Suites:** 3 passed, 3 total
- **Snapshots:** 0 total
- **Time:** 6.136 s

### 4.2 Typecheck TypeScript (`tsc --noEmit`)
- `client-atten`: `npx tsc --noEmit` $\rightarrow$ **0 lỗi (Exit code 0)**
- `client-scanner`: `npx tsc --noEmit` $\rightarrow$ **0 lỗi (Exit code 0)**
- `client-admin`: `npx tsc --noEmit` $\rightarrow$ **0 lỗi (Exit code 0)**

### 4.3 Git Check & Mã Màu Tồn Dư
- `git diff --check` $\rightarrow$ **Exit code 0 (Hoàn toàn sạch)**
- Grep kiểm tra màu tím/indigo trong thư mục `src/`:
  ```powershell
  rg -n -i "purple|violet|indigo|#6366f1|#8b5cf6" client-admin/src client-atten/src client-scanner/src
  ```
  $\rightarrow$ **0 kết quả** (Không còn mã màu hoặc class tím nào trong giao diện).
- Grep kiểm tra Google Fonts:
  ```powershell
  rg -n "fonts.googleapis|fonts.gstatic" client-admin client-atten client-scanner
  ```
  $\rightarrow$ **0 kết quả** (100% tự host font nội bộ).

---

## 5. Số Liệu Bundle Production Thực Tế Sau Build

| Ứng dụng | File HTML | File CSS | File JavaScript chính | Chunks phụ trợ | Font Assets tự host |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`client-atten`** | `0.71 kB` (gzip: `0.47 kB`) | `index-C0aOmrDK.css`: **`67.07 kB`** | `index-D20B2D9N.js`: **`461.36 kB`** | *N/A* | 31 tệp font WOFF/WOFF2 (tổng ~380 kB) |
| **`client-scanner`** | `0.91 kB` (gzip: `0.52 kB`) | `index-Dp95laty.css`: **`65.80 kB`** | `index-PqLPFuMC.js`: **`428.05 kB`** | `esm-CuJYLdlD.js` (ZXing): **`477.54 kB`** | 31 tệp font WOFF/WOFF2 (tổng ~380 kB) |
| **`client-admin`** | `0.71 kB` (gzip: `0.46 kB`) | `index-DVhEbIMr.css`: **`55.34 kB`** | `index-CtCdSs54.js`: **`300.37 kB`** | `xlsx-BHKh7vjA.js`: **`424.11 kB`**<br>`AttendeesScreen`: `144.59 kB`<br>`DashboardScreen`: `55.33 kB` | 31 tệp font WOFF/WOFF2 (tổng ~380 kB) |

---

## 6. Bằng Chứng Nghiệm Thu Hình Ảnh & Bảng Mã Băm SHA-256

Toàn bộ 18 ảnh màn hình được thu thập trực tiếp bằng kịch bản tương tác CDP thực tế ([capture_v3.mjs](file:///D:/QLDA/qr-attendance-system/.agents/scratch/capture_v3.mjs)) qua Microsoft Edge Headless, lưu tại thư mục:
`D:\QLDA\qr-attendance-system\.agents\bao-cao-antigravity\assets\inner-ui-v3\`

> [!IMPORTANT]
> **Xác nhận tính độc lập tuyệt đối:** Toàn bộ 18 file có mã băm SHA-256 hoàn toàn khác biệt nhau (0% trùng lặp). Không có màn hình nào bị trắng, không bị redirect lỗi, và không có ảnh nào bị sao chép từ màn khác.

| Tên tệp ảnh | Tuyến đường (Route) & Trạng thái giao diện | Viewport | Kích thước | Mã băm SHA-256 |
| :--- | :--- | :--- | :--- | :--- |
| `atten-event-detail-1440.png` | `http://localhost:8443` — Màn chi tiết sự kiện Desktop (layout 2 cột, sticky rail bên phải, Tabs Radix UI) | 1440×900 | 336 KB | `47B210B29449E9552D6D3D4D297C3F0E865A61B7C87D5C4865D2AE2AC6D36069` |
| `atten-event-detail-1024.png` | `http://localhost:8443` — Màn chi tiết sự kiện Tablet (bố cục co giãn thích ứng) | 1024×768 | 286 KB | `7A0A8C9B2D065B78CDD8E949CF06D92549D827400A0B5CA2BFDF1E33502E2EF6` |
| `atten-event-detail-375.png` | `http://localhost:8443` — Màn chi tiết sự kiện Mobile (compact stepper, bottom bar nổi) | 375×812 | 138 KB | `2B39063BF080C527D282974438E6D0B9F20425FC5D9EBD3CE16447831CF39C89` |
| `atten-event-banner-success.png` | `http://localhost:8443` — Banner vector `workshop-banner.svg` hiển thị sắc nét không bị 404 | 1440×600 | 277 KB | `024F53A632B2D4979FE16C5AE78E2B7BB46A02078C9D197C583BA79D7780B998` |
| `atten-fallback-media-test.png` | `http://localhost:8443` — Kiểm thử `SafeImage` kích hoạt fallback SVG khi media bị lỗi 404 | 1440×700 | 89 KB | `3DF6CE8F4FE6DA26212797ACB5590C41B98209239B0E4454BC9C61DB3975925C` |
| `scanner-console-1440.png` | `http://localhost:5174` — Console soát vé Desktop (Sidebar trái, Viewfinder cam, tiến độ cổng) | 1440×900 | 105 KB | `876FFCBD55C2C86DE04C0096CCC5F68EFD645624DEA4FD9336E5055F6BAAFB8F` |
| `scanner-console-375.png` | `http://localhost:5174` — Console soát vé Mobile (Viewfinder toàn màn hình, nút thủ công min-h 48px) | 375×812 | 52 KB | `3996E0ACF68C4572828D6FEB74C2FEB164E655C794C832519D01FE63F3D41055` |
| `scanner-overlay-success.png` | `http://localhost:5174` — Kết quả 1: Server xác nhận thành công (thẻ xanh `#0E2A1F`, icon CheckCircle) | 375×812 | 43 KB | `7CC8642A4D2FFE7DCBAC6AF5BC2572C4247DFCFEDAD9645B3B399FCD54C86468` |
| `scanner-overlay-offline.png` | `http://localhost:5174` — Kết quả 2: Đã lưu offline IndexedDB (thẻ hổ phách `#2B1D0B`, icon CloudArrowUp) | 375×812 | 53 KB | `BC2D2153FDBE73A024CC763B0BC54A3EDA7FD7BE0740EFF9B3ACA94CE7CBCF01` |
| `scanner-overlay-duplicate.png` | `http://localhost:5174` — Kết quả 3: Cảnh báo vé quay vòng (thẻ đỏ trầm `#2B0E0E`, icon Prohibit) | 375×812 | 52 KB | `424C5FBAC3ECFFCA8DB29077D0BCE1AAE9E3192150B908B663AEA90D5BAEC158` |
| `scanner-overlay-invalid.png` | `http://localhost:5174` — Kết quả 4: Từ chối bảo mật/sai chữ ký HMAC (thẻ viền xám, icon XCircle) | 375×812 | 45 KB | `C9C8B6ED1A5047F7BF2BA548D22616B9FCB9295E008A21856B1DC0A7A4FCB349` |
| `scanner-overlay-system-error.png` | `http://localhost:5174` — Kết quả 5: Lỗi hạ tầng thiết bị (thẻ đỏ viền đỏ, icon WarningOctagon) | 375×812 | 42 KB | `7ACC0708588C26318F0DA15C451EA8FE85F96B3688CDE261178CF6F47CACDD26` |
| `scanner-stats-375.png` | `http://localhost:5174` — Màn hình Thống kê ca trực (Donut chart & tỷ lệ công suất cổng) | 375×812 | 47 KB | `E5B137FA88F9F47ECDBAD01406C99323311B6B1C25F3B62B9EA728EB8B6F106B` |
| `scanner-settings-375.png` | `http://localhost:5174` — Màn hình Cài đặt thiết bị (Thông tin staff, switch âm thanh, link sync queue) | 375×812 | 55 KB | `0DAA5E80A897D464B220165CC166E7386FA96A95025FF50656D46D8B95232519` |
| `scanner-sync-queue-375.png` | `http://localhost:5174` — Màn hình Hàng đợi ngoại tuyến (Quản lý các lượt quét IndexedDB & dọn dẹp) | 375×812 | 26 KB | `F0ADB4E9680722E8981E1407868663F22F9895999B2D46C0E08FDD036D460EBD` |
| `admin-dashboard-1440.png` | `http://localhost:5173` — Màn hình Bàn điều hành Quản trị Desktop (Live metrics, điều phối ca) | 1440×900 | 35 KB | `294DA5686A6D481C0BB48A2EC28A6E254E856AB99F410AE4C748E9E377374A03` |
| `admin-attendees-1440.png` | `http://localhost:5173` — Danh sách Người tham dự Desktop (Bảng dữ liệu vé, bộ lọc trạng thái) | 1440×900 | 35 KB | `13735089D1E8B35234E8047EE35BAB586A18FC75C07E6386703D1F66383BC797` |
| `admin-attendees-1024.png` | `http://localhost:5173` — Danh sách Người tham dự Tablet (Co giãn bảng điều hành) | 1024×768 | 32 KB | `D73A46B8791E090E4B524099C9BD23CD6648752056964DB8213B4BC1F7FD4910` |

---

## 7. Mục Chưa Kiểm Chứng Trên Thiết Bị Vật Lý

Theo đúng nguyên tắc minh bạch kỹ thuật của skill `antigravity-reporting`:
1. **Cảm biến Camera thực tế:** Quá trình nghiệm thu được thực hiện trong môi trường Edge Headless CDP. Trình duyệt ảo không có luồng video vật lý từ cảm biến camera điện thoại thật, nên màn hình hiển thị thông báo `ĐANG KẾT NỐI CAMERA` và nút `THỬ LẠI KẾT NỐI` (đúng thiết kế dự phòng khi chưa cấp quyền). Việc quét mã QR từ thấu kính máy ảnh quang học cần được kiểm tra bổ sung trên thiết bị di động thực tế khi triển khai tại sự kiện.
2. **Quét Barcode quang học tốc độ cao:** Việc giải mã QR qua BarcodeDetector/ZXing đã pass qua luồng mô phỏng và unit test, nhưng độ trễ khi lấy nét trong điều kiện thiếu sáng hoặc màn hình điện thoại khách bị lóa chưa đo đạc được trên môi trường headless.

---

## 8. Kết Luận

- Toàn bộ 5 yêu cầu cốt lõi trong **Prompt Antigravity V3** đã được hoàn thành 100%.
- Không còn bất kỳ mã màu tím/glow cũ, asset 404 hay phụ thuộc Google Fonts nào trong toàn bộ 3 ứng dụng client.
- Bộ ảnh nghiệm thu 18 tệp đạt tính duy nhất tuyệt đối về SHA-256.
- Đủ điều kiện chuyển trạng thái **TASK-13** sang **`DONE`**.
