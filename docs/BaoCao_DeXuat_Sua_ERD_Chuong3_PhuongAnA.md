# Báo cáo đề xuất chuẩn hóa Mô hình ERD & Cơ sở dữ liệu (Chương III) — Phương án A

> **Mục đích tài liệu:** Tổng hợp hiện trạng cơ sở dữ liệu trong mã nguồn và báo cáo hiện tại, giải trình lý do chọn **Phương án A** (giữ nguyên cấu trúc DB trong code, chuẩn hóa ngữ nghĩa theo phạm vi **PTIT – cơ sở TP.HCM, quy mô ~1.000 người**, vẽ lại sơ đồ ERD chuẩn ký hiệu) để phục vụ rà soát độc lập trước khi cập nhật file Word chính thức (`docs/BaoCao_DoAn_QLDAPM_HeThongDiemDanhQR_CapNhat.docx`).

---

## 1. Bối cảnh dự án & Vấn đề cần rà soát

- **Đề tài:** Hệ thống điểm danh sự kiện bằng mã QR (*Đồ án môn học Quản lý dự án phần mềm*).
- **Phạm vi triển khai đã điều chỉnh ở Chương I:**
  - **Nơi áp dụng:** Học viện Công nghệ Bưu chính Viễn thông – cơ sở TP.HCM (1 cơ sở duy nhất).
  - **Quy mô dự kiến:** Khoảng **1.000 người** tham dự trong 1 cơ sở.
  - **4 nhóm đối tượng sử dụng (`Bảng 1.1`):**
    1. `Super Admin`: Quản trị kỹ thuật cấp cơ sở (quản lý đơn vị/CLB, tài khoản, kiểm duyệt sự kiện, giám sát nhật ký).
    2. `Organizer`: Đại diện Khoa, Phòng ban, Đoàn – Hội hoặc CLB tại cơ sở tạo và vận hành sự kiện của đơn vị mình.
    3. `Scanner Staff`: Cộng tác viên/nhân viên trực cổng quét QR và check-in thủ công (hỗ trợ lưu tạm ngoại tuyến).
    4. `Attendee`: Sinh viên, giảng viên và khách mời tại cơ sở đăng ký vé miễn phí (xác minh OTP qua email, không cần tài khoản).
- **Vấn đề gặp phải ở Chương III (`III. Thiết kế cơ sở dữ liệu`):**
  - Thiết kế CSDL ban đầu mang dáng dấp mô hình **SaaS đa doanh nghiệp** (multi-tenant thương mại), nên khi thu hẹp phạm vi về 1 cơ sở PTIT TP.HCM (~1.000 người), một số thuật ngữ, mô tả trường và sơ đồ **Hình 3.9 (ERD)** bị lệch ngữ cảnh, sai chuẩn ký hiệu và còn thiếu quan hệ so với mã nguồn.

---

## 2. Kết quả đối chiếu mã nguồn thực tế (`server/src/models/`)

Hệ thống hiện cài đặt **10 Mongoose collection** trên MongoDB:

| Nhóm | STT | Collection | File mô hình | Mục đích thực tế trong code | Ghi chú liên quan phạm vi PTIT 1 cơ sở |
| :--- | :-: | :--- | :--- | :--- | :--- |
| **Nghiệp vụ cốt lõi** | 1 | `Organization` | `Organization.model.js` | Lưu đơn vị tổ chức sự kiện (`name`, `slug`, `plan`, `status`, `isActive`, `ownerEmail`). | Hợp lý nếu định nghĩa là **Đơn vị/Khoa/Đoàn – Hội/CLB** trong PTIT. Trường `plan` (`free\|pro\|enterprise`) là dư thừa thương mại (chưa dùng để giới hạn hạn mức). |
| | 2 | `User` | `User.model.js` | Tài khoản `super_admin`, `organizer`, `scanner_staff`; khóa `organizationId` (bắt buộc trừ `super_admin`), `assignedEvents[]`, 2FA TOTP, khóa đăng nhập sai 5 lần. | Khớp trực tiếp phân quyền ở Chương I & II. |
| | 3 | `Event` | `Event.model.js` | Thông tin sự kiện, `organizationId`, nội dung public (`agenda[]`, `highlights[]`, `tags[]`, `gallery[]`, `organizerInfo`), `location` (tọa độ geo-fence), `gates[]`, lịch sử duyệt (`submittedBy`, `reviewedBy`, `cancelledBy`, `reviewHistory[]`), `settings`, `stats`. | Một phần `organizerInfo` có thể hiểu là tên hiển thị ban tổ chức; mô hình nhúng (embedded document) `gates[]`, `location`, `settings`, `stats` tận dụng đúng thế mạnh NoSQL MongoDB. |
| | 4 | `TicketType` | `TicketType.model.js` | Hạng vé theo sự kiện (`eventId`, `name`, `quantityLimit`, `quantitySold`, `isActive`, `price`, `description`, `perks[]`, `allowedSessions[]`). | Trường `price` hiện chỉ nhận `0` (vé miễn phí) và `allowedSessions` đang là trường dự phòng chưa sử dụng. |
| | 5 | `Attendee` | `Attendee.model.js` | Người tham dự & vé QR (`eventId`, `ticketTypeId` không bắt buộc, `fullName`, `email`, `phone`, `qrCode`, `qrSecret`, `qrVersion`, `ticketCode`, `status`, `cancelledBy`, `checkIn{checkInBy, method, manualReason...}`, `customFields`). | Unique index `(eventId, email)` và `(eventId, ticketCode)`; `ticketTypeId` để tùy chọn phục vụ cả đăng ký công khai lẫn import Excel thiếu cột hạng vé. |
| | 6 | `CheckInLog` | `CheckInLog.model.js` | Nhật ký điểm danh chỉ thêm (append-only): `eventId`, `attendeeId`, `scannedBy`, `importedBy`, `clientScanId`, `importKey`, `result`, `method`, `source`, `manualReason`, `gate`, `deviceId`. | Phục vụ kiểm toán toàn hệ thống, chống xử lý trùng và rà soát check-in thủ công. |
| | 7 | `Announcement` | `Announcement.model.js` | Thông báo của ban tổ chức theo sự kiện (`eventId`, `createdBy`, `title`, `body`, `isPinned`). | Thông báo đổi phòng, lịch trình, nhắc nhở sinh viên trước sự kiện. |
| **Kỹ thuật / Phiên** | 8 | `RegistrationChallenge` | `RegistrationChallenge.model.js` | Phiên xác minh OTP 6 số qua email khi đăng ký vé (`eventId`, `ticketTypeId`, `codeHash`, `cooldownKey`, `attempts`, `expiresAt` TTL 10 phút). | Bảng tạm có TTL index tự xóa; đảm bảo người đăng ký không nhập sai/giả email sinh viên. |
| | 9 | `SyncQueue` | `SyncQueue.model.js` | Hàng đợi đồng bộ lượt quét ngoại tuyến (`eventId`, `ownerUserId`, `clientScanId`, `token`, `status`, `attemptCount`, `leaseUntil`). | Chống check-in trùng khi Scanner Staff mất mạng ở hội trường/sân trường. |
| | 10 | `RefreshToken` | `RefreshToken.model.js` | Quản lý vòng đời refresh token, xoay vòng (rotation) và thu hồi theo `family` (`userId`, `tokenHash`, `expiresAt` TTL 7 ngày). | Bảng kỹ thuật bảo mật phiên đăng nhập cho `client-admin` và `client-scanner`. |

### Đánh giá tính khả dụng với quy mô ~1.000 người / 1 cơ sở PTIT
- **Không cần sửa DB trong code:** Toàn bộ 10 collection hoạt động ổn định cùng controller, validator, 3 ứng dụng frontend và bộ kiểm thử tự động hiện có. Với ~1.000 người dùng tại 1 cơ sở (khoảng 1.000–5.000 bản ghi `Attendee` & `CheckInLog` mỗi học kỳ), dữ liệu chỉ chiếm vài megabyte — hoàn toàn nhẹ nhàng, không dư tải và vẫn hỗ trợ đầy đủ tách quyền giữa nhiều CLB/Khoa/Đoàn – Hội trong trường.
- **Không xóa collection `Organization`:** Thay vì xóa bảng này (gây vỡ toàn bộ API quản trị & phân quyền), chỉ cần **định nghĩa lại đúng ngữ nghĩa PTIT** trong tài liệu thiết kế.

---

## 3. Các lỗi hiện hữu ở Chương III cần sửa (trong Word trước khi chốt)

### 3.1. Lỗi ngữ cảnh SaaS trong mô tả bảng (`Bảng 3.1`, `Bảng 3.3`, `Bảng 3.4`)
1. **Dưới tiêu đề `- Collection: Organization` (`[269]`):** Đang ghi *"Tổ chức tổ chức sự kiện (đơn vị thuê/dùng hệ thống)."* $\rightarrow$ lộ rõ bối cảnh SaaS thương mại cho nhiều công ty thuê.
2. **Trường `plan` ở `Bảng 3.1`:** Đang ghi *"free \| pro \| enterprise \| Gói dịch vụ (chỉ lưu thông tin)"* $\rightarrow$ cần chú thích rõ là trường dự phòng mở rộng trong schema, **không sử dụng trong triển khai nội bộ PTIT**.
3. **Trường `price`, `allowedSessions` ở `Bảng 3.4`:** Cần ghi rõ phạm vi PTIT chỉ phát hành vé miễn phí (`price = 0`), hai trường này chỉ giữ ở mức dự phòng schema.
4. **Cấu trúc 10 collection chưa tách nhóm:** Chưa phân biệt giữa **7 thực thể nghiệp vụ** và **3 thực thể hỗ trợ kỹ thuật/bảo mật** (`RegistrationChallenge`, `SyncQueue`, `RefreshToken`).

### 3.2. Lỗi ký hiệu & quan hệ trên `Hình 3.9` (Mô hình ERD hiện tại)
1. **Sai chuẩn ký hiệu ERD:** `Hình 3.9` đang vẽ các hộp chữ nhật nối thẳng/cong với dòng chữ `1 — N` trơn, **không theo chuẩn ERD Chen** (thiếu **hình thoi mối quan hệ chứa động từ** như *thuộc, tổ chức, phát hành, đăng ký, ghi nhận...* và đường nối thẳng vuông góc chuẩn mực). Đường vẽ hiện tại dùng Graphviz uốn cong chéo nhau.
2. **Tạo tam giác quan hệ chưa giải thích rõ bản số:** Vẽ đồng thời `Event (1–N) TicketType`, `TicketType (1–N) Attendee`, và `Event (1–N) Attendee`. Thực tế trong `Attendee.model.js`, `eventId` bắt buộc còn `ticketTypeId` là **tùy chọn (`0..1`)** (trường hợp Organizer nhập danh sách Excel không kèm hạng vé), cần thể hiện bản số rõ ràng `(0..1) — (0..N)` thay vì `1 — N` cứng nhắc.
3. **Thiếu các quan hệ tham chiếu người thực hiện (`User`) so với code:**
   - `Event` tham chiếu `User` ở cả vai trò người gửi duyệt/duyệt/hủy (`submittedBy`, `reviewedBy`, `cancelledBy`), không chỉ `assignedEvents` (`N–N` cho nhân viên soát vé).
   - `Attendee` có `checkIn.checkInBy` và `cancelledBy` tham chiếu `User`.
   - `CheckInLog` có `scannedBy` và `importedBy` tham chiếu `User`.
4. **Xung đột phạm vi mức khái niệm (`RefreshToken`):** `RefreshToken` là bảng kỹ thuật thuần về phiên đăng nhập JWT. Đặt lẫn lộn ngang hàng với `Event`/`Attendee` trên ERD mức khái niệm dễ bị giảng viên HTTT/QLDA bắt bẻ (*"ERD nghiệp vụ sao lại có bảng RefreshToken?"*).

---

## 4. Đề xuất chi tiết theo Phương án A (để gửi AI khác rà soát)

### 4.1. Định nghĩa lại ngữ nghĩa theo PTIT TP.HCM (~1.000 người)
- **`Organization`** $\rightarrow$ Đổi định nghĩa thành: **"Đơn vị tổ chức sự kiện tại PTIT TP.HCM (Khoa, Phòng ban, Đoàn – Hội, Câu lạc bộ)"**.
- **Xử lý trường dự phòng:** Ghi chú rõ ở `Bảng 3.1` (`plan`) và `Bảng 3.4` (`price`, `allowedSessions`) rằng *"Đây là các trường dự phòng phục vụ khả năng mở rộng hệ thống; trong phạm vi triển khai tại PTIT TP.HCM, toàn bộ sự kiện miễn phí (`price = 0`) và không áp dụng phân gói dịch vụ (`plan`)."*
- **Phân tầng thực thể trong phần dẫn Mục `III.1. Mô hình ERD`:**
  - Nêu rõ hệ thống có **7 thực thể nghiệp vụ cốt lõi** (`Organization`, `User`, `Event`, `TicketType`, `Attendee`, `CheckInLog`, `Announcement`) và **3 thực thể hỗ trợ kỹ thuật/phiên** (`RegistrationChallenge`, `SyncQueue`, `RefreshToken`).

### 4.2. Hai phương án thiết kế lại `Hình 3.9` (Mô hình ERD) — Xin ý kiến AI review

Mình đề xuất trình bày **`Hình 3.9`** theo **chuẩn Chen ERD** (Hình chữ nhật Thực thể + Hình thoi Quan hệ có động từ + Bản số rõ ràng + Đường nối thẳng vuông góc, không cong vẹo) với 2 biến thể để cân nhắc:

- **Lựa chọn A1 (Khớp 1–1 toàn bộ 10 collection với `Hình 3.10` và `Bảng 3.1–3.10`):**
  - Vẽ đủ **10 thực thể** trên `Hình 3.9`, nhưng phân màu/nhóm trực quan (ví dụ: nhóm Nghiệp vụ nền trắng/xanh nhạt, nhóm Kỹ thuật phiên `RegistrationChallenge`, `SyncQueue`, `RefreshToken` nền xám nhạt kèm chú thích phân loại).
  - **Ưu điểm:** Khớp tuyệt đối 1–1 số lượng giữa `Hình 3.9` (10 thực thể), `Hình 3.10` (10 collection) và `Bảng 3.1–3.10` — an toàn cho môn **Quản lý dự án phần mềm** khi giảng viên đếm khớp bảng.
  - **Nhược điểm:** `RefreshToken` và `SyncQueue` xuất hiện trên ERD dễ bị giảng viên thiên về phân tích thiết kế hướng dữ liệu (HTTT) hỏi vì sao đưa bảng kỹ thuật vào ERD khái niệm.

- **Lựa chọn A2 (ERD nghiệp vụ chuẩn học thuật — 7 hoặc 8 thực thể chính; tách bảng kỹ thuật sang `Hình 3.10`):**
  - `Hình 3.9` (ERD khái niệm) chỉ biểu diễn **7 thực thể nghiệp vụ** (`Organization`, `User`, `Event`, `TicketType`, `Attendee`, `CheckInLog`, `Announcement`) + `RegistrationChallenge` (tùy chọn vì gắn trực tiếp quy trình OTP đăng ký ở Chương II).
  - Bảng kỹ thuật hệ thống (`RefreshToken`, `SyncQueue`) được trình bày đầy đủ ở **`Hình 3.10` (Sơ đồ cấu trúc collection vật lý)** và `Bảng 3.7`, `Bảng 3.9`, kèm câu giải thích rõ lý do ngay đoạn dẫn của `Hình 3.9` và `Hình 3.10`.
  - **Ưu điểm:** Sơ đồ ERD thoáng, cực kỳ chuẩn học thuật, đúng bản chất phân tích thiết kế (ERD mức khái niệm tách khỏi bảng phiên/hàng đợi vật lý).
  - **Nhược điểm:** Số hộp trên `Hình 3.9` (7–8 thực thể) khác số collection trên `Hình 3.10` (10 collection), cần câu dẫn giải thích chặt chẽ để không bị hiểu nhầm là vẽ thiếu.

### 4.3. Sơ đồ quan hệ & bản số chuẩn đề xuất (dựa trên Mongoose schema thực tế)

Dưới đây là tập quan hệ chuẩn (nếu chọn A1 dùng toàn bộ; nếu chọn A2 giữ 7 thực thể nghiệp vụ cốt lõi):

```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : "quản lý (0..N)"
    ORGANIZATION ||--o{ EVENT : "tổ chức (0..N)"
    USER }o--o{ EVENT : "được phân công soát vé (N-N)"
    USER ||--o{ EVENT : "gửi / duyệt / hủy sự kiện (0..N)"
    EVENT ||--o{ TICKET_TYPE : "phát hành hạng vé (1..N)"
    EVENT ||--o{ ATTENDEE : "có người tham dự (0..N)"
    TICKET_TYPE |o--o{ ATTENDEE : "thuộc hạng vé (0..1 -> 0..N)"
    EVENT ||--o{ ANNOUNCEMENT : "có thông báo (0..N)"
    USER ||--o{ ANNOUNCEMENT : "đăng thông báo (0..N)"
    ATTENDEE |o--o{ CHECK_IN_LOG : "có lịch sử quét (0..1 -> 0..N)"
    EVENT |o--o{ CHECK_IN_LOG : "ghi nhận lượt quét (0..1 -> 0..N)"
    USER |o--o{ CHECK_IN_LOG : "thực hiện quét / nhập (0..1 -> 0..N)"
    EVENT ||--o{ REGISTRATION_CHALLENGE : "tạo phiên OTP (0..N)"
    TICKET_TYPE ||--o{ REGISTRATION_CHALLENGE : "giữ chỗ tạm (0..N)"
    EVENT |o--o{ SYNC_QUEUE : "chờ đồng bộ (0..1 -> 0..N)"
    USER |o--o{ SYNC_QUEUE : "gửi hàng đợi (0..1 -> 0..N)"
    USER ||--o{ REFRESH_TOKEN : "duy trì phiên (0..N)"
```

*(Lưu ý khi chuyển sang hình vẽ cho Word: vẽ hoàn toàn bằng ký hiệu **ERD Chen chuẩn** hoặc **Crow's Foot vuông góc 90°** — đường thẳng/gấp khúc sạch sẽ, không uốn cong Graphviz; `Hình 3.10` cũng được vẽ lại thẳng/vuông góc 90° đồng bộ toàn bộ 10 collection.)*

---

## 5. Phạm vi dự kiến sẽ cập nhật vào file Word (sau khi duyệt xong)

Sau khi bạn dùng AI khác rà soát và chốt **Lựa chọn A1 hoặc A2**, phần chỉnh sửa trong `docs/BaoCao_DoAn_QLDAPM_HeThongDiemDanhQR_CapNhat.docx` sẽ chỉ giới hạn trong mục **`Thiết kế cơ sở dữ liệu`** (Chương III):
1. Cập nhật đoạn mô tả dẫn đầu mục `Mô hình ERD` (`[259]`): giải thích phạm vi PTIT 1 cơ sở (~1.000 người) và phân loại thực thể nghiệp vụ vs kỹ thuật.
2. Vẽ lại `Hình 3.9` (`image14.png`) theo chuẩn ERD đường thẳng/vuông góc (không cong vẹo, đúng bản số thực tế của code).
3. Vẽ lại `Hình 3.10` (`image15.png`) theo đường nối vuông góc 90° sạch sẽ cho đủ 10 collection.
4. Cập nhật mô tả `Collection: Organization` (`[269]`), `Bảng 3.1` (`plan`) và `Bảng 3.4` (`price`, `allowedSessions`) bỏ ngữ cảnh *"đơn vị thuê/dùng hệ thống"* và *"gói dịch vụ thương mại"*.
5. **Không sửa** mã nguồn DB (`server/src/models/*`) và **không sửa** các chương khác (`I, II, IV, V, VI`).

---

## 6. Bộ câu hỏi gợi ý để bạn nhờ AI khác rà soát tài liệu này

Bạn có thể gửi nguyên tệp này kèm câu hỏi sau cho AI thứ hai:
> *"Hãy đóng vai giảng viên hướng dẫn môn Quản lý dự án phần mềm (yêu cầu ký hiệu chuẩn môn HTTT/UML/ERD). Hệ thống của mình triển khai cho 1 cơ sở PTIT TP.HCM (~1.000 người, nhiều Khoa/CLB tổ chức sự kiện miễn phí). Đọc báo cáo đề xuất Phương án A đính kèm và đánh giá:*
> *1. Giữ lại 10 collection trong code và định nghĩa `Organization` thành Đơn vị/Khoa/CLB thuộc PTIT có hợp lý và thuyết phục không?*
> *2. Với `Hình 3.9` (ERD), mình nên chọn Lựa chọn A1 (vẽ đủ 10 thực thể khớp 1–1 với 10 bảng bên dưới, có phân biệt nhóm kỹ thuật) hay Lựa chọn A2 (chỉ vẽ 7–8 thực thể nghiệp vụ trên ERD, còn `RefreshToken`/`SyncQueue` đưa sang sơ đồ bảng vật lý `Hình 3.10`)?*
> *3. Các lực lượng bản số `(0..1)`, `(0..N)`, `(1..N)` và quan hệ trong mục 4.3 đã chặt chẽ chưa, còn thiếu hoặc dư quan hệ nào dễ bị giảng viên bắt bẻ không?"*
