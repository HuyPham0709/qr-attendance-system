# Prompt Antigravity V4 — Hoàn tất frontend thật, loại bỏ UI cũ và dùng ảnh sự kiện thật

Bạn đang làm việc tại `D:\QLDA\qr-attendance-system`.

## Mục tiêu bắt buộc

Hoàn tất phần frontend còn dở sau V3. Không được xem việc đổi màu tím sang cam/lime là redesign hoàn chỉnh. Ba ảnh người dùng cung cấp cho thấy source hiện tại vẫn còn layout và component cũ:

1. `client-scanner/src/views/screens/StatsScreen.tsx`: nội dung co thành một cụm nhỏ ở đầu trang, khoảng trống desktop rất lớn, tiêu đề và tên sự kiện sát/chồng nhau, donut lặp lại cùng số liệu với bốn KPI, nút “Cập nhật” trôi giữa trang.
2. `client-scanner/src/views/components/ManualCheckInModal.tsx`: modal cũ, search field có hai vòng focus màu cam/đỏ, trạng thái ban đầu gần như trống và chưa hướng dẫn nghiệp vụ.
3. `client-atten/src/components/CheckoutModal.tsx`: còn nguyên theme cũ `slate/indigo`, glow tím, modal tối, stepper tương phản thấp và form generic. Đây là bằng chứng trực tiếp rằng báo cáo V3 chưa phản ánh đúng source.
4. `client-atten/public/assets/placeholders/`: hiện chỉ có SVG minh hoạ dung lượng rất nhỏ. Người dùng yêu cầu **ảnh sự kiện thật dùng trong sản phẩm, không phải ảnh test, placeholder, SVG giả ảnh hay ảnh chụp mock**.

## Nguyên tắc làm việc

- Đọc `AGENTS.md`, `.agents/project-overview.md`, `.agents/task-board.md`, skill `project-management`, `ui-ux-pro-max` và `antigravity-reporting` trước khi sửa.
- Giữ toàn bộ thay đổi chưa commit. Tuyệt đối không `git reset`, `git clean`, checkout đè file hoặc xoá file untracked.
- Dùng GitNexus query/impact nếu có thể; nếu CLI không trả kết quả thì ghi rõ giới hạn, không bịa output.
- Sửa theo lát cắt nhỏ: Scanner Stats → Manual Check-in → Attendee Checkout → media thật → rà soát toàn bộ route còn sót UI cũ.
- Giữ nguyên contract API và nghiệp vụ đã có. Không tạo số liệu biểu đồ giả, không thêm thanh toán online giả, không hard-code người tham dự giả vào production.
- Dùng Radix primitives đã cài cho Dialog/Checkbox/Select/Tabs khi phù hợp, Phosphor cho icon. Không tự vẽ lại icon phổ biến bằng SVG inline.

## A. Scanner Stats — thiết kế lại bố cục, không chỉ thay màu

Sửa `StatsScreen.tsx` thành dashboard vận hành cổng thực sự hữu ích:

- Desktop dùng toàn bộ vùng nội dung hợp lý, `max-width` khoảng 1180–1280px, lưới cân bằng và không để hơn nửa viewport trống vô nghĩa.
- Header có title, event name, trạng thái dữ liệu/“Cập nhật lần cuối” và nút refresh rõ ràng ở toolbar. Sửa line-height để hai dòng không đè nhau.
- Một vùng tổng quan duy nhất cho `đã vào / tổng đăng ký / còn lại / tỷ lệ`; bỏ việc lặp cùng dữ liệu ở donut và bốn card.
- Hiển thị phân bổ theo cổng từ `gateStats` nếu dữ liệu thật tồn tại. Nếu chỉ có một cổng, hiển thị trạng thái vận hành của cổng đó thay vì ẩn cả khối và để trang trống.
- Chỉ thêm recent activity/timeline khi lấy được từ state/API hiện có. Nếu backend không có dữ liệu, dùng empty state trung thực; không sinh dữ liệu mẫu.
- Mobile 375px ưu tiên đọc nhanh bằng một tay; desktop 1440px có mật độ thông tin hợp lý. Không hover-lift mọi card, không gradient trang trí trong chart/progress.
- Dùng Phosphor icons, token Venue Signal và typography hiện có.

## B. Manual Check-in — sửa modal và toàn bộ state nghiệp vụ

Refactor `ManualCheckInModal.tsx` sang Radix Dialog hoặc primitive truy cập tương đương:

- Có focus trap, `aria-labelledby`, `aria-describedby`, Esc để đóng, trả focus về trigger và khóa scroll nền.
- Chỉ có **một** focus indicator. Hiện tại global `:focus-visible` cộng với `focus:border-[#FF5A36]` tạo hai vòng viền. Chuẩn hoá thành một ring 2px có offset rõ, không đỏ/cam chồng nhau.
- Trạng thái ban đầu phải có hướng dẫn ngắn: nhập tối thiểu 2 ký tự, có thể tìm theo tên/email/số điện thoại. Không để một hộp trống khó hiểu.
- Có đầy đủ loading, debounce, empty, error, kết quả, đã check-in, selected attendee, lý do bắt buộc, submitting, success/failure.
- Kết quả tìm kiếm dùng dữ liệu API thật. Không thêm tên/email demo vào source production.
- Touch target tối thiểu 44–48px, nội dung không bị bàn phím mobile che. Test với danh sách dài và tên dài.
- Sử dụng label thật cho input/textarea, thông báo lỗi liên kết bằng `aria-describedby`; không dựa riêng vào màu.

## C. Checkout Attendee — xoá hoàn toàn frontend cũ

Thiết kế lại `client-atten/src/components/CheckoutModal.tsx` theo art direction **Editorial Ticket / Venue Signal**, đồng bộ với `Home` và `EventDetail`:

- Xoá toàn bộ `slate-*`, `indigo-*`, glow tím `rgba(99,102,241,...)` và dark generic modal trong component này.
- Desktop: dialog sáng màu giấy `#FFFDF7`, viền `#E2DDD0`, header có event context, summary vé rõ ràng và footer action gọn. Mobile: bottom sheet/screen hợp lý, không cắt nội dung khi bàn phím mở.
- Stepper có label đọc được, active/completed/current state rõ cả bằng text/icon, đạt tương phản. Tránh các chấm nhỏ mờ.
- Bước 1 phải phân biệt tên vé, số lượng, đơn giá, tổng tiền; câu “hệ thống chỉ ghi nhận đăng ký, không thu tiền trực tuyến” phải dễ thấy và không gây hiểu nhầm.
- Bước 2 dùng form field có label, error inline, autofill attributes, input mode phù hợp. Với đăng ký nhóm, mỗi người là một section có thứ tự, tên loại vé và trạng thái lỗi riêng.
- Checkbox điều khoản dùng Radix Checkbox hoặc input native thật, có keyboard/focus đầy đủ; không dùng `div onClick` giả checkbox.
- Trạng thái processing/partial success/failure giữ nguyên logic tuần tự hiện tại nhưng trình bày rõ ai thành công, ai thất bại. Không làm mất dữ liệu người dùng khi quay lại sửa.
- Có cảnh báo khi đóng form đã nhập dở. Không đóng khi đang submit.

## D. Ảnh sự kiện thật trong sản phẩm — không placeholder/test

Đây là yêu cầu nghiệm thu cứng:

- Thay các SVG giả ảnh ở `client-atten/public/assets/placeholders/` bằng bộ ảnh raster sự kiện thực tế, production-ready, lưu local dưới `client-atten/public/assets/events/`.
- Chấp nhận ảnh do đội dự án sở hữu, ảnh có giấy phép cho phép sử dụng, hoặc ảnh tạo sinh dành riêng cho dự án. Mỗi ảnh phải có nguồn/quyền sử dụng ghi trong `client-atten/public/assets/events/ATTRIBUTION.md`.
- Định dạng ưu tiên WebP/JPEG, ảnh hero tối thiểu 1600×900, gallery tối thiểu 1200px cạnh dài, dung lượng tối ưu hợp lý. Không đổi đuôi SVG thành WebP giả.
- Không dùng Picsum, W3Schools, hotlink từ website ngoài, data URI, ảnh test, pattern vector, gradient art, chữ mô phỏng ảnh hoặc screenshot giao diện.
- Cập nhật seed/API fallback để trả đường dẫn `/assets/events/...` thật. `SafeImage` chỉ dùng một fallback raster có chủ đích khi ảnh lỗi; tên constant và folder không được còn gọi là `PLACEHOLDER`.
- Kiểm chứng từng URL trả `200`, `Content-Type: image/webp` hoặc `image/jpeg`, browser có `naturalWidth > 0`, không trả `index.html`.

## E. Rà soát phần frontend cũ còn sót

Không dừng ở ba file trên. Duyệt toàn bộ route/component của `client-atten` và `client-scanner`, đặc biệt `GroupTickets`, `DigitalPass`, `TicketLookup`, `EventPickerScreen`, `SettingsScreen`, `SyncDetailScreen`, overlay và navigation.

Chạy ít nhất các tìm kiếm sau và xử lý kết quả theo ngữ cảnh:

```powershell
rg -n -i "slate-|indigo-|purple|violet|99,102,241|placeholder|mock|demo|shadow-2xl|gradient" client-atten/src client-scanner/src
rg -n "<svg|focus:border|focus-visible|outline" client-atten/src client-scanner/src
```

Không cấm mọi gradient trong mọi trường hợp, nhưng mỗi kết quả còn lại phải được giải thích trong báo cáo. Không tuyên bố “0 kết quả” nếu command thực tế vẫn có kết quả.

## F. Nghiệm thu bằng route thật và ảnh chụp thật

“Ảnh thật, không test” nghĩa là ảnh sự kiện thật trong UI và screenshot lấy từ ứng dụng đang chạy thật:

- Chạy server và ba client theo cổng trong `AGENTS.md`; dùng dữ liệu seed/API thật của dự án.
- Không chèn DOM giả qua DevTools, không dùng trang test riêng, không ghép ảnh, không đổi text bằng script CDP, không dùng screenshot fallback và không chụp cùng một route để đặt nhiều tên.
- Ảnh chụp phải chứa URL/route và trạng thái do thao tác người dùng thật tạo ra. Tắt/ẩn mọi dev simulator và quick demo control trong khung hình nghiệm thu.
- Chụp tối thiểu:
  - Scanner Stats: 1440×900, 1024×768, 375×812.
  - Manual Check-in: initial, loading hoặc kết quả API thật, selected + reason, validation error; ít nhất một desktop và một mobile.
  - Attendee Checkout: step 1, step 2 validation, group registration, processing/result; desktop và mobile.
  - Home/Event Detail: hero và gallery dùng ảnh raster thật, desktop và mobile.
- Lưu dưới `.agents/bao-cao-antigravity/assets/frontend-v4/`.
- Lập manifest gồm file, route, viewport, hành động tạo state, timestamp, SHA-256. Hash khác nhau chỉ là kiểm tra phụ; chất lượng và đúng state phải được kiểm tra trực quan từng ảnh.

## G. Quality gates

Chạy và ghi lại output thật:

```powershell
cd client-scanner
npx tsc --noEmit
npm run build

cd ../client-atten
npx tsc --noEmit
npm run build

cd ../client-admin
npx tsc --noEmit
npm run build

cd ../server
npm test

cd ..
git diff --check
```

Ngoài ra kiểm tra keyboard navigation, focus ring, 200% zoom, overflow ngang ở 375/768/1024/1440 và `prefers-reduced-motion`.

## H. Báo cáo bắt buộc

Tạo báo cáo mới trong `.agents/bao-cao-antigravity/` theo skill `antigravity-reporting`, cập nhật `README.md` và `.agents/task-board.md`.

Báo cáo phải có:

- lỗi tái hiện và nguyên nhân theo file/dòng;
- danh sách file sửa thật;
- ảnh sự kiện, kích thước, định dạng và nguồn/quyền sử dụng;
- route/state/viewport cho từng screenshot;
- kết quả command nguyên bản, kể cả command fail hoặc grep còn kết quả;
- giới hạn còn lại và việc chưa làm.

Không được đánh dấu task `DONE` nếu một trong các điều sau còn tồn tại: Checkout vẫn slate/indigo; Stats còn khoảng trống desktop lớn; Manual modal còn double focus ring; asset vẫn nằm trong `placeholders`; screenshot lấy từ test/mock state; hoặc chưa kiểm tra trực quan từng ảnh.
