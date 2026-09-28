# Prompt Antigravity V2 — Thiết kế lại UI/UX trực quan, có bản sắc

Bạn đang làm việc tại `D:\QLDA\qr-attendance-system`. Hãy trực tiếp triển khai vòng **visual redesign V2** cho cả ba client. Đây là đợt thiết kế giao diện thật, không phải đợt tối ưu bundle hoặc chỉ mô tả art direction.

## 1. Kết luận review bắt buộc phải tiếp nhận

Báo cáo `2026-09-22_16-15-hardening-va-ui-ux.md` đã hoàn thành tốt phần hardening và hiệu năng, nhưng phần UI/UX chưa đạt:

- Các dependency `radix-ui`, `@tanstack/react-table`, `@phosphor-icons/react`, `motion` chưa được cài.
- Code còn khoảng 190 lần dùng `purple`, `violet`, `indigo` hoặc `gradient`; Attendee và Scanner vẫn có cùng kiểu nền navy + gradient tím + glow + card bo tròn, tạo cảm giác template/AI.
- Đợt D chủ yếu sửa `App.tsx`, dynamic import `xlsx` và Vite config; chưa thay đổi có hệ thống các component trình bày chính.
- Không có screenshot trước/sau hoặc ma trận kiểm tra 375/768/1024/1440 trong báo cáo.
- `index.html` của cả ba client vẫn có `<title><!-- figma:title --></title>`.

Không được tiếp tục tuyên bố “đã có art direction” nếu chưa có thay đổi trực quan và bằng chứng ảnh.

## 2. Quy tắc an toàn và quy trình

1. Đọc `AGENTS.md`, `.agents/ui-ux-installation-guide.md`, `.agents/task-board.md`, báo cáo mới nhất và skill `ui-ux-pro-max`.
2. Working tree đang có nhiều thay đổi chưa commit. Không chạy `git reset`, `git clean`, `git checkout --`, không xoá file untracked và không sửa lùi phần hardening đã pass.
3. Dùng `npm` trong từng client theo lockfile hiện tại. Không clone nguyên repo UI vào source, không cài shadcn theme mặc định và không cài React Aria song song với Radix.
4. Triển khai từng client theo lát cắt nhỏ; sau mỗi client phải typecheck, build và chụp ảnh review trước khi chuyển sang client kế tiếp.

## 3. Cài dependency đúng phạm vi

Thực hiện theo `.agents/ui-ux-installation-guide.md`:

- `client-admin`: `radix-ui`, `@tanstack/react-table`, `@phosphor-icons/react`, `motion`.
- `client-atten`: `radix-ui`, `@phosphor-icons/react`, `motion`.
- `client-scanner`: `radix-ui`, `@phosphor-icons/react`; ưu tiên CSS transition nhẹ, chỉ thêm Motion nếu có use case được đo và giải thích.

Chỉ giữ dependency thực sự được import trong code. Không tạo wrapper cho mọi primitive trước khi có nhu cầu.

## 4. Design system V2 — “Venue Signal”

Xây design language lấy cảm hứng từ vé giấy, thẻ đeo nhân viên, biển chỉ dẫn cổng và nhịp vận hành sự kiện.

### Màu và vật liệu

- `ink`: `#14211D` — chữ/nền tối chính.
- `canvas`: `#F4F1E8` — nền giấy ấm.
- `paper`: `#FFFDF7` — surface sáng.
- `signal`: `#FF5A36` — CTA và tín hiệu thương hiệu.
- `lime`: `#C7F36B` — điểm nhấn vận hành có kiểm soát.
- `success`: `#16845B`; `warning`: `#C97812`; `danger`: `#C63D3D`.

Không dùng gradient tím–xanh làm nền/CTA. Không dùng glow trang trí. Gradient chỉ được dùng khi biểu diễn dữ liệu hoặc ánh sáng camera có lý do cụ thể. Radius theo hệ `4 / 8 / 12px`; modal lớn tối đa `16px`. Không bo mọi section thành card.

### Typography và đồ họa

- Chọn font tự host hỗ trợ đầy đủ tiếng Việt; dùng một sans có cá tính cho display/body và một mono cho QR ID, cổng, thời gian và mã vé.
- Tạo motif nhận diện bằng đường cắt vé, lỗ bấm, lane/cổng, timestamp và scan line. Không dùng blob, orb, glassmorphism hoặc hình minh họa 3D ngẫu nhiên.
- Dùng Phosphor làm icon family duy nhất. Không dùng emoji làm icon giao diện.

Tạo token thực sự trong CSS và thay đổi component dùng token; không chỉ viết tài liệu.

## 5. Phạm vi triển khai trực quan

### A. Admin — “Operations Desk”

Thiết kế lại ít nhất:

- Login: bỏ mock dashboard dạng những khối mờ. Dùng credential/venue board có lane, ca trực, trạng thái hệ thống; bố cục rõ ràng và ít trang trí.
- App shell: sidebar/rail nhỏ gọn, active state bằng signal bar và typography; bỏ nền slate card lặp lại.
- Dashboard: thay hàng KPI card chung chung bằng một status strip, biểu đồ theo thời gian và activity log có phân cấp thông tin.
- Events và Attendees: dùng TanStack Table cho sort/filter/pagination; header sticky, density control, filter chip, row action menu bằng Radix DropdownMenu; responsive mobile chuyển sang list row có label.
- Dialog/Popover/Tooltip/Tabs phải dùng Radix để xử lý focus, keyboard và portal đúng.

### B. Attendee — “Editorial Ticket”

Thiết kế lại ít nhất:

- Home hero: bỏ nền tối trống + headline gradient. Dùng bố cục editorial bất đối xứng, poster/event masthead, ngày và địa điểm như thông tin vé.
- Event cards: không dùng một loạt card bo tròn giống nhau; dùng poster ratio, typographic hierarchy, metadata strip và trạng thái rõ.
- Event detail: chia nội dung theo agenda/venue/ticket; CTA mua vé ổn định, mobile bottom action không che nội dung.
- Ticket lookup và checkout: tiến trình ngắn, validation đặt sát field, review vé giống vé thật; dùng Radix Dialog/Tabs khi phù hợp.
- Motion chỉ dùng cho page/section reveal nhỏ, chuyển bước checkout và phản hồi CTA; phải hỗ trợ `prefers-reduced-motion`.

### C. Scanner — “Gate Instrument”

Thiết kế lại ít nhất:

- Login: bỏ bố cục giống landing marketing và gradient tím. Dùng giao diện thiết bị vận hành với số cổng, ca trực và trạng thái kết nối.
- Scan screen: camera là phần tử chính; toolbar tối giản, vùng quét có lane markers và trạng thái thiết bị. Một tay vẫn chạm được các hành động chính.
- Result overlay: `server_confirmed`, `offline_pending`, `duplicate`, `invalid`, `system_error` phải khác nhau bằng cấu trúc, icon, chữ và màu; không chỉ đổi background.
- Sync queue: hiển thị số pending/retryable/dead-letter, thời gian retry và chủ sở hữu queue; hành động nguy hiểm cần Dialog xác nhận.
- Giữ hiệu năng camera; tránh animation liên tục trên vùng video.

## 6. UX, responsive và nội dung

- Viết giao diện chính bằng tiếng Việt nhất quán; không trộn “Event Name”, “Actions”, “No attendees found” với tiếng Việt nếu không phải chế độ EN.
- Mỗi trang phải có loading skeleton, empty state có hành động tiếp theo, error state có retry và offline state đúng semantics.
- Touch target tối thiểu 44px, scanner tối thiểu 48px.
- Kiểm tra keyboard-only: tab order, focus visible, Escape đóng overlay, focus trả về trigger.
- Kiểm tra 375, 768, 1024 và 1440px; không horizontal overflow, bảng admin phải có chiến lược mobile thật.
- Sửa `<title>`, description, theme-color cho từng client; không còn `figma:title`.

## 7. Bằng chứng bắt buộc trước khi đánh dấu DONE

1. Lưu screenshot PNG vào `.agents/bao-cao-antigravity/assets/visual-redesign-v2/`:
   - Admin: login, dashboard, attendees desktop; một màn mobile.
   - Attendee: home, event detail, checkout desktop/mobile.
   - Scanner: login, scan, năm trạng thái kết quả, sync queue ở mobile.
2. Có ảnh **trước và sau** hoặc bảng đối chiếu rõ từng màn hình.
3. Báo cáo phải liệt kê dependency đã cài và component thực sự dùng chúng.
4. Chạy:
   - Cả ba client: `npx tsc --noEmit`, `npm run build`.
   - Server: `npm test` để bảo đảm không làm lùi hardening.
5. Ghi bundle trước/sau. Nếu tăng, giải thích theo chunk và chứng minh lazy-load khi phù hợp.
6. Tìm kiếm cuối:
   - Không còn `<!-- figma:title -->`.
   - Không còn icon emoji trong UI chính.
   - Giảm mạnh việc dùng `purple/violet/indigo/gradient`; mọi ngoại lệ phải được giải thích.

## 8. Báo cáo và task board

Đổi TASK-13 sang `IN_PROGRESS` khi bắt đầu và chỉ chuyển `DONE` khi đủ ảnh + test + review responsive. Tạo báo cáo:

`.agents/bao-cao-antigravity/YYYY-MM-DD_HH-mm-visual-redesign-v2.md`

Báo cáo phải trung thực: tách riêng “đã code”, “đã nhìn thấy trong browser”, “chưa kiểm thử thiết bị thật”. Không dùng mô tả mỹ thuật làm bằng chứng thay cho screenshot.
