# Báo cáo rà soát lỗi, rủi ro và prompt hardening/UI/UX

- **Thời gian:** 2026-09-22 15:19 (GMT+7)
- **Người thực hiện:** OpenAI Codex
- **Phạm vi:** Toàn bộ server, ba client, cấu hình package và quy trình Antigravity.
- **Mục tiêu:** Xác định rủi ro còn lại sau đợt sửa scanner, kiểm chứng baseline và chuẩn bị prompt triển khai có thứ tự ưu tiên cho Antigravity Code.

## 1. Kết quả kiểm chứng hiện tại

| Hạng mục | Kết quả |
|---|---|
| `client-admin`: typecheck + build | PASS; initial JS khoảng 740.14 KB, gzip 235.33 KB; còn cảnh báo chunk > 500 KB |
| `client-atten`: typecheck + build | PASS; còn cảnh báo Vite về `__dirname` và JSON import `.figma/make/site.json` |
| `client-scanner`: typecheck + build | PASS; còn các cảnh báo Vite tương tự |
| `server`: `npm test` | 18/19 PASS; 1 test kỳ vọng `invalid_signature`, code trả `malformed` khi AES-GCM ciphertext bị sửa |
| GitNexus | Không tái chạy được trong phiên Codex do `@ladybugdb/core` báo `spawnSync C:\WINDOWS\system32\cmd.exe ENOENT`; đã dùng `rg` và call-site review làm fallback |

## 2. Lỗi và rủi ro còn lại

### P0 — có thể làm sai dữ liệu/audit

1. Check-in cập nhật attendee, event stats và audit log bằng nhiều write rời; log failure đang bị nuốt. Crash giữa các write có thể tạo attendee đã check-in nhưng thiếu stats/log.
2. Offline service biến exception thành `failed`; client có thể coi response là acknowledgement và xoá record. Lỗi DB/network tạm thời có nguy cơ trở thành mất dữ liệu vĩnh viễn.
3. Queue không gắn chủ sở hữu staff/device. Máy dùng chung đổi tài khoản có thể đồng bộ lượt cũ dưới `scannedBy` mới.
4. `clientTimestamp`, `gate`, `deviceId` chưa được xác minh đủ ở server; có thể backdate/future-date hoặc ghi cổng không thuộc event.
5. Baseline server còn 1 test fail do test mô tả sai tầng phát hiện tamper của AES-GCM; đây là lỗi contract test, không nên sửa bằng cách làm yếu mã hoá.

### P1 — bảo mật và độ bền vận hành

1. QR token offline nằm trong `localStorage`: đồng bộ, dung lượng nhỏ và đọc được bởi mọi JavaScript cùng origin nếu có XSS.
2. `BarcodeDetector` không phủ mọi browser; camera cần HTTPS/localhost nhưng chưa có decoder fallback.
3. Endpoint sync chưa có limiter riêng; batch tối đa lớn gây rủi ro tải DB/CPU.
4. Server chưa thấy CSP/Helmet và body limit tường minh; cần kiểm tra middleware tương thích Express 5/Mongoose 9.
5. Media URL event chỉ là string; seed/UI dùng Picsum và W3Schools, gây phụ thuộc ngoài, tracking, hình ảnh ngẫu nhiên và cảm giác template.
6. Root có dependency typo `mongdb: "*"`, là rủi ro typosquatting/supply-chain; hai client còn lẫn lockfile npm/pnpm.
7. Working tree có nhiều thay đổi chưa commit, làm tăng rủi ro ghi đè và khó phục hồi khi tiếp tục sửa diện rộng.

### P2 — UI/UX và maintainability

1. Admin initial chunk khoảng 740 KB; cần route/component splitting và dynamic import cho `xlsx`/chart nặng.
2. `client-atten` và `client-scanner` còn scaffold/cảnh báo Vite từ Figma Make.
3. Ba app chưa có một design language phân vai; pattern card/placeholder/asset ngoài làm giao diện dễ giống template sinh tự động.
4. Thiếu nghiệm thu E2E cho breakpoint, keyboard, screen reader, offline state và camera thiết bị thật.
5. Một số comment/tài liệu đã lệch code hiện tại.

## 3. Quyết định đề xuất cho UI/UX

Không dùng một UI kit hoàn chỉnh làm giao diện mặc định. Chọn Radix UI Primitives làm nền hành vi accessible, TanStack Table cho bảng admin, Phosphor làm một họ icon và Motion cho ít micro-interaction cần thiết. React Aria là phương án thay thế tốt nếu xây design system mới từ đầu, nhưng không nên cài đồng thời với Radix trong repo này.

Thiết kế ba trải nghiệm theo nhiệm vụ: admin là bàn điều hành sự kiện; attendee mang ngôn ngữ vé/sự kiện dạng editorial; scanner giống công cụ hiện trường tương phản cao. Token, typography tiếng Việt tự host, layout và nội dung thật tạo bản sắc; thư viện chỉ giải quyết hành vi/accessibility.

## 4. Tài liệu bàn giao

- Prompt sẵn để Antigravity triển khai: `.agents/prompts/2026-09-22-antigravity-hardening-ui-ux.md`.
- Prompt yêu cầu ưu tiên data consistency, offline reliability và hardening trước đợt UI; có gate test/build và chuẩn báo cáo tại `.agents/bao-cao-antigravity/`.
- Không sửa code sản phẩm trong đợt rà soát này; working tree hiện hữu được bảo toàn.
