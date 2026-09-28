# Prompt Antigravity V3 — Sửa UI bên trong sau Visual Redesign

Tiếp tục tại repository `D:\QLDA\qr-attendance-system`. Đợt V2 đã đổi màn đăng nhập và cài thư viện, nhưng review code + ảnh thực tế cho thấy các màn bên trong chưa được migration đầy đủ. Hãy **reopen TASK-13**, chuyển sang `IN_PROGRESS`, sửa trực tiếp code và chỉ đánh dấu `DONE` sau khi nghiệm thu lại.

## 1. Bằng chứng review phải tiếp nhận

### Attendee Event Detail (`localhost:8443`)

Ảnh người dùng cho thấy:

- Banner bị lỗi, browser hiện alt text “Đào tạo Kỹ năng Lập trình” và một mảng xám rất lớn.
- API đang trả `banner: /assets/placeholders/workshop-banner.svg`, nhưng asset không tồn tại trong `client-atten/public`; Vite trả `index.html` cho URL ảnh nên decode thất bại.
- `EventDetail.tsx` vẫn là theme cũ: `bg-slate-*`, `text-white`, `text-slate-*`, `indigo`, `violet`, gradient tím, glow và card bo tròn. Nó xung đột trực tiếp với root mới `canvas/paper/ink`, tạo chữ có tương phản rất thấp trên nền xám.
- CTA countdown vẫn tím, thông tin sự kiện khó đọc, bottom CTA cố định trên cả desktop và che nội dung.
- `EventDetail.tsx` chưa dùng design token/Phosphor/Radix nhất quán; còn nhiều SVG viết tay và tabs thủ công.

### Scanner sau đăng nhập (`localhost:5174`)

Ảnh người dùng và code cho thấy:

- Sidebar/ScanScreen vẫn dùng `VibeTicket`, trong khi Attendee dùng `VenueSignal`.
- `Sidebar.tsx` và `ScanScreen.tsx` vẫn hard-code `#6366f1`, `#8b5cf6`, `bg-indigo-*`, `text-indigo-*`, gradient tím, glow và `slate-950` cũ.
- Navigation vẫn dùng SVG viết tay dù báo cáo nói đã thay toàn bộ bằng Phosphor.
- Khung camera và progress bar còn gradient tím; nút kiểm tra thủ công quá rộng và cùng cấp thị giác với hành động quét chính.
- Demo controls chiếm diện tích lớn trên desktop. Trong DEV vẫn phải mặc định thu gọn và chỉ mở khi người phát triển chủ động.
- Brand, trạng thái, mật độ sidebar và hoạt động gần đây chưa theo “Gate Instrument” Venue Signal.

### Báo cáo/bằng chứng V2 không hợp lệ

- `atten-home-1440.png` và `atten-lookup-1440.png` có cùng SHA-256; cặp mobile cũng giống nhau.
- `scanner-login-375.png`, `scanner-console-375.png`, `scanner-sync-375.png` có cùng SHA-256.
- Báo cáo ghi Radix `^1.4.3`, Motion `^12.34.0`, nhưng package hiện tại là Radix `^1.6.7`, Motion `^13.4.0`.
- Báo cáo ghi main bundle Attendee `249.20 kB`, Scanner `241.67 kB`; build review hiện tại là Attendee khoảng `429.17 kB`, Scanner khoảng `397.35 kB` cộng ZXing chunk `477.54 kB`.
- Báo cáo nói đã xóa sạch gradient tím nhưng review source còn 141 dòng khớp `purple|violet|indigo|gradient|glow` trong ba client.
- Font vẫn tải runtime từ Google Fonts; yêu cầu V2 là self-host.

Không sửa báo cáo cũ để che sai lệch. Tạo báo cáo V3 mới, nêu rõ những lỗi của nghiệm thu V2 và kết quả sửa thật.

## 2. Quy tắc an toàn

1. Đọc `AGENTS.md`, skill `project-management`, `ui-ux-pro-max`, `antigravity-reporting` và báo cáo review mới nhất.
2. Không chạy `git reset`, `git clean`, `git checkout --`; không xóa file untracked và không làm lùi hardening/offline sync.
3. Dùng npm riêng từng client. Không chạy `npm install` ở root.
4. Trước khi sửa, chạy GitNexus impact cho `EventDetail`, `ScanScreen`, `Sidebar`; nếu GitNexus lỗi, dùng `rg` + import/call sites và ghi rõ fallback.
5. Giữ các màn đăng nhập mới đang hoạt động; chỉ chỉnh brand/token nếu cần đồng bộ.

## 3. Đợt A — sửa media pipeline và Event Detail

### 3.1 Media không được vỡ

1. Tạo helper dùng chung `resolveMediaUrl()` và component `EventMedia`/`SafeImage`:
   - URL `https://...` giữ nguyên.
   - `/uploads/...` phải resolve về origin backend/API thích hợp.
   - `/assets/...` phải trỏ tới asset thật trong `client-atten/public`.
   - Chuỗi rỗng/null trả fallback.
2. Tạo đủ SVG placeholder cục bộ mà seed đang tham chiếu, tối thiểu:
   - `workshop-banner.svg`, `workshop-1.svg`, `workshop-2.svg`.
   - `event-tech-banner.svg`, `event-gallery-1.svg`, `event-gallery-2.svg`, `event-gallery-3.svg`.
   - `organizer-logo.svg`.
3. Thêm `onError` fallback cho banner, poster video, logo organizer và gallery. Không để alt text trôi trên hero hoặc vùng xám rỗng.
4. Test HTTP asset phải trả `image/svg+xml`, không phải `text/html` từ SPA fallback. Kiểm tra Network không còn 404/media decode error.

### 3.2 Viết lại `EventDetail.tsx` theo Venue Signal

Không vá từng class lẻ. Tách màn hình thành component rõ ràng và migration toàn bộ khỏi theme cũ:

- `EventHero`: nền paper/ink, ảnh hoặc placeholder thật, chiều cao desktop hợp lý 320–420px, mobile theo aspect ratio; không để khoảng trống 520px khi ảnh lỗi.
- `EventFacts`: ngày, giờ, địa điểm và organizer bằng `paper/canvas/ink/signal`, icon Phosphor.
- `TicketSelector`: ticket stub rõ giá, quyền lợi, số lượng; nút tăng/giảm tối thiểu 44px, có aria-label.
- `EventInfoTabs`: dùng Radix Tabs, keyboard Left/Right/Home/End hoạt động.
- `RegistrationSummary`: desktop là rail `sticky` trong content grid; mobile mới dùng bottom bar. Không dùng `fixed bottom-0` trên desktop và không che nội dung.
- Giá vé hiển thị tự nhiên: “Miễn phí”, “500.000 ₫”, hoặc “Từ miễn phí đến 500.000 ₫”; không dùng chuỗi khó hiểu `MIỄN PHÍ – 500.000đ`.

Loại khỏi EventDetail: `indigo`, `violet`, `purple`, gradient tím, glow, `text-white` trên paper, dark cards slate và SVG icon viết tay. Tất cả text phải đạt tương phản WCAG AA trên background thực tế.

### 3.3 Giảm bundle Attendee

- Lazy-load `CheckoutModal`, màn pass/group ticket và các phần nặng nếu hợp lý.
- Import Phosphor icon theo cách không kéo toàn bộ module; đo lại bundle bằng output Vite thực tế.
- Không khai báo kết quả bundle trong report trước khi chạy build cuối.

## 4. Đợt B — migration toàn bộ Scanner bên trong

### 4.1 Brand và token

- Dùng một tên thương hiệu duy nhất: `VENUESIGNAL`; subtitle phù hợp từng app.
- Thay `VibeTicket` trong `Sidebar`, `EventPickerScreen`, `SettingsScreen` và nội dung liên quan.
- Dùng token Venue Signal trong `index.css`; tạo semantic classes/tokens cho surface, border, text, accent, status. Không hard-code purple/indigo trong component.
- Dark mode của scanner được giữ vì phù hợp hiện trường, nhưng accent chính là `signal #FF5A36`, verified/success là `lime/success`, warning amber, danger red.

### 4.2 Scan console

- Thay khung ngắm, scan line, progress bar và active navigation khỏi tím sang Venue Signal.
- Camera là primary surface. Khi camera chưa mở/lỗi, hiển thị trạng thái cụ thể và CTA retry; không dùng noise/gradient để che lỗi.
- Nút “Kiểm tra thủ công” là secondary action, kích thước vừa đủ; không cạnh tranh với thao tác quét tự động.
- Demo panel mặc định đóng ở cả desktop/mobile; mở qua icon/dev disclosure có nhãn rõ và chỉ tồn tại khi `import.meta.env.DEV`.
- Recent activity dùng icon Phosphor theo trạng thái thay vì text `OK`, `×`, `2×` trong hình tròn.
- Sidebar phải xử lý tên event/staff dài bằng tooltip hoặc layout 2 dòng; không cắt thành “Nhân Viên So...”.
- Dùng Phosphor cho nav/logout/logo; bỏ SVG viết tay.

### 4.3 Các màn Scanner khác

Audit và migration cùng token cho:

- `EventPickerScreen`
- `StatsScreen`
- `SettingsScreen`
- `SyncDetailScreen`
- `ManualCheckInModal`
- `ScanResultOverlay`
- `OfflineBanner`, `BottomNav`, `RecentScansStrip`

Năm trạng thái scan phải phân biệt bằng icon + heading + hướng dẫn + màu. Không dùng màu làm tín hiệu duy nhất. Dialog dọn queue phải gọi đúng action xoá record đã sync; hiện code chỉ gọi `refreshQueue()` nhưng label nói “Dọn dẹp”, cần sửa semantics hoặc đổi nhãn đúng chức năng.

## 5. Đợt C — self-host font và smoke review Admin

1. Bỏ `fonts.googleapis.com`/`fonts.gstatic.com` khỏi ba `index.html`.
2. Self-host WOFF2 trong từng client hoặc dùng package Fontsource, có preload hợp lý và fallback font. Không để production phụ thuộc Google Fonts.
3. Smoke review các màn Admin sau đăng nhập ở 1440 và 1024; sửa token/contrast/overflow nếu có. Không redesign lại login nếu không có lỗi.

## 6. Kiểm chứng bắt buộc

### Code và build

- `client-atten`: `npx tsc --noEmit`, `npm run build`.
- `client-scanner`: `npx tsc --noEmit`, `npm run build`.
- `client-admin`: typecheck/build smoke regression.
- `server`: `npm test`.
- `git diff --check`.
- `rg -n -i "purple|violet|indigo|#6366f1|#8b5cf6" client-admin/src client-atten/src client-scanner/src` phải không còn trong UI production; ngoại lệ phải liệt kê và giải thích.
- `rg -n "fonts.googleapis|fonts.gstatic" client-admin client-atten client-scanner` phải không còn.

### Browser và ảnh

Chụp từ route/trạng thái thật, không sao chép một ảnh sang nhiều tên. Lưu vào:

`.agents/bao-cao-antigravity/assets/inner-ui-v3/`

Tối thiểu:

- Attendee: Event Detail desktop 1440×900, tablet 1024×768, mobile 375×812; ảnh banner thành công và một test fallback media.
- Scanner: console desktop 1440×900, console mobile 375×812, stats, settings, sync queue, mỗi trạng thái result overlay.
- Admin: dashboard và attendees desktop smoke screenshot.

Trong report, với mỗi ảnh ghi URL/route, viewport, dữ liệu/trạng thái và timestamp. Chạy `Get-FileHash`; các màn khác nhau không được có hash giống nhau. Mở lại từng PNG để xác nhận ảnh không trắng, không cùng một màn, không có broken image, không có text bị che/cắt và không có CTA phủ nội dung.

Kiểm tra console/network: không uncaught error, không failed media request, không response `text/html` cho file ảnh.

## 7. Báo cáo

Tạo:

`.agents/bao-cao-antigravity/YYYY-MM-DD_HH-mm-inner-ui-bugfix-v3.md`

Báo cáo phải tách:

- Lỗi đã tái hiện.
- Nguyên nhân code.
- File và component đã sửa.
- Kết quả typecheck/build/test thật.
- Bundle thật từ output cuối.
- Danh sách screenshot cùng SHA-256.
- Mục chưa test trên camera/thiết bị thật.

Chỉ chuyển TASK-13 về `DONE` khi toàn bộ gate trên pass. Không dùng mô tả thiết kế thay cho ảnh hoặc code.
