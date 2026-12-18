# Luồng thuyết trình hệ thống điểm danh QR

## Vai trò và quyền quyết định

| Vai trò | Việc được làm | Ranh giới quan trọng |
|---|---|---|
| Khách | Xem sự kiện đã duyệt, chọn vé miễn phí, xác minh email, nhận QR | Không thấy bản nháp, hồ sơ chờ duyệt hoặc sự kiện của tổ chức bị khóa. Một email chỉ đăng ký một lần cho mỗi sự kiện. |
| Nhà tổ chức | Tạo và sửa bản nháp, tạo hạng vé miễn phí, gửi duyệt, xem người tham dự và thống kê, gán Staff, ngừng bán vé, hủy sự kiện | Không tự công khai, tự duyệt hoặc tự tạo thêm nhà tổ chức. Hồ sơ đã gửi duyệt bị khóa. Không rút hồ sơ khi đã phát vé. |
| Admin | Duyệt/từ chối từng sự kiện, ghi lý do và lịch sử; duyệt/khóa tổ chức; quản lý tài khoản nhà tổ chức; giám sát và hủy khẩn cấp | Admin là người kiểm duyệt độc lập, không sửa nội dung thay nhà tổ chức. Thao tác hủy giữ dữ liệu vé và điểm danh. |
| Staff | Xem sự kiện được gán, quét QR tại cổng hợp lệ, xem kết quả đồng bộ | Không quản lý sự kiện/vé/người dùng; lượt quét offline chỉ chờ máy chủ xác nhận. |

Admin có vai trò rõ ràng: kiểm tra hồ sơ sự kiện và vé trước khi công khai, quản lý tổ chức/tài khoản, xử lý sự cố và kiểm toán. Tách người soạn khỏi người duyệt giúp trình bày được trách nhiệm của từng bên.

## Trạng thái sự kiện

```mermaid
flowchart LR
    A[Bản nháp] -->|Nhà tổ chức gửi duyệt| B[Chờ Admin duyệt]
    B -->|Admin từ chối kèm lý do| C[Bị từ chối]
    C -->|Nhà tổ chức sửa và gửi lại| B
    B -->|Admin duyệt| D[Đã công khai]
    B -->|Rút hồ sơ khi chưa phát vé| A
    D -->|Rút khi chưa phát vé| A
    D -->|Kết thúc theo thời gian| E[Đã kết thúc]
    A -->|Hủy| F[Đã hủy]
    D -->|Hủy có lưu dấu| F
```

Hệ thống chỉ trả sự kiện công khai khi **Admin đã duyệt**, trạng thái là đã công khai/đang diễn ra, chưa hết giờ và tổ chức đang hoạt động. Nhà tổ chức không thể sửa nội dung/vé trong khi chờ duyệt. Sau duyệt có thể ngừng bán hạng vé; chỉnh sửa nội dung phải rút về nháp và gửi duyệt lại trước khi phát bất kỳ vé nào. Hủy là lưu trạng thái, thời điểm và người thực hiện; không xóa vé hoặc lịch sử quét.

## Trình tự trình diễn đề xuất

1. **Chuẩn bị trước khi chiếu:** cần một sự kiện tương lai đã được Admin duyệt để trang công khai có nội dung. Các sự kiện cũ được chuyển sang bản nháp/chờ duyệt có chủ đích; không tự động duyệt dữ liệu cũ. Có một tổ chức hoạt động, một nhà tổ chức, một tài khoản Admin có mã xác thực hai bước, một Staff được gán sự kiện, ít nhất một cổng và hạng vé miễn phí còn chỗ.
2. **Trang công khai:** mở sự kiện mẫu đã duyệt, cho thấy mô tả, địa điểm, giờ và vé miễn phí. Hồ sơ mới chưa gửi duyệt không xuất hiện.
3. **Nhà tổ chức:** tạo sự kiện mới ở ngày tương lai, nhập địa điểm/cổng, tạo hạng vé miễn phí có sức chứa, gửi duyệt. Sau khi gửi, nút sửa nội dung và vé bị khóa. Nếu Admin từ chối, xem lý do, sửa rồi gửi lại.
4. **Admin:** mở danh sách chờ duyệt, đọc hồ sơ và hạng vé, duyệt. Kiểm tra lịch sử người duyệt/thời gian. Đây là bước bắt buộc nằm giữa tạo sự kiện và khách đặt vé.
5. **Khách:** tải lại trang công khai, chọn hạng vé miễn phí, nhận mã xác minh ở email và xác nhận. Chỉ sau xác nhận mới cấp QR, tăng số vé đã phát.
6. **Nhà tổ chức:** gán Staff vào sự kiện. Staff chọn đúng sự kiện/cổng; nếu chưa được gán hoặc tổ chức bị khóa thì không có quyền soát vé.
7. **Staff:** quét QR trong cửa sổ mở cổng. Lần đầu được máy chủ xác nhận; quét lại có mã lượt mới bị từ chối trùng. Có thể cho xem hàng đợi offline nhưng không diễn giải vé chờ đồng bộ là đã cho khách vào.
8. **Nhà tổ chức/Admin:** xem số đăng ký, số điểm danh và nhật ký. Nếu minh họa hủy, dùng sự kiện phụ: sau hủy dữ liệu vẫn còn trong trang quản trị/kiểm toán nhưng biến mất khỏi công khai và không còn quét được.

## Các điểm cần nói chính xác

- Chính sách hiện tại chỉ cấp **vé miễn phí**. Hệ thống chưa tích hợp thanh toán vé trả phí.
- Vé email dùng QR hợp lệ theo phiên bản vé cho đến khi bị thu hồi/hết thời gian sự kiện; bật tính năng QR quay vòng cần một luồng phát/hiển thị riêng. Không giới thiệu QR email tĩnh là QR thay đổi liên tục.
- Email từ thư mục Spam có thể chặn ảnh nhúng; tệp PNG đính kèm vẫn dùng được. Kiểm tra email thực tế trên hộp thư trình diễn.
- Quét offline chỉ có kết quả tạm. Máy chủ xác nhận khi đồng bộ; sự kiện hết giờ, bị hủy/khóa hoặc vé đã dùng có thể bị từ chối. Giờ trên máy quét không quyết định tính hợp lệ.
- Check-in thủ công có lý do và nhật ký, vẫn chịu điều kiện duyệt/giờ/cổng; nó bỏ qua kiểm tra vị trí theo thiết kế. Trình diễn camera/GPS/SMTP thật cần kiểm tra trên thiết bị và môi trường sẽ dùng.

## Kiểm tra nhanh trước buổi trình bày

- Mở cả bốn dịch vụ và xác nhận kết nối MongoDB replica set ở trạng thái primary.
- Đồng hồ máy chủ, ngày tổ chức và cửa sổ mở cổng khớp với kịch bản; muốn quét trực tiếp thì sự kiện phải đang trong cửa sổ mở cổng.
- Chuẩn bị hai trình duyệt hoặc hồ sơ đăng nhập riêng cho Admin và nhà tổ chức để tránh ghi đè phiên.
- Xác nhận sự kiện mẫu có địa điểm thật, cổng hợp lệ, vé miễn phí còn chỗ và đã được Admin duyệt.
- Chuẩn bị email nhận mã OTP do người trình bày kiểm soát; kiểm tra cả Inbox và Spam.
- Cấp quyền camera/GPS cho thiết bị quét trước khi lên trình bày, hoặc dùng luồng check-in thủ công với lý do để trình diễn logic máy chủ.
