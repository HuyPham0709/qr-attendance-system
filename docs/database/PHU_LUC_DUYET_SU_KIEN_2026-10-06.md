# Phụ lục mô hình dữ liệu: kiểm duyệt từng sự kiện

Báo cáo Word `Bao_cao_co_so_du_lieu_QR_Attendance_2026-10-06.docx` được lập trước khi thêm chính sách Admin duyệt sự kiện. Phụ lục này mô tả phần schema mới; số liệu và đánh giá trong báo cáo Word là ảnh chụp tại thời điểm lập báo cáo, không phải kết quả nghiệm thu sau thay đổi.

## ERD bổ sung

```mermaid
erDiagram
    ORGANIZATION ||--o{ EVENT : "so huu"
    ORGANIZATION ||--o{ USER : "tai khoan"
    USER o|--o{ EVENT : "gui duyet submittedBy"
    USER o|--o{ EVENT : "duyet reviewedBy"
    USER o|--o{ EVENT : "huy cancelledBy"
    EVENT ||--o{ EVENT_REVIEW_HISTORY : "luu moi quyet dinh"
    USER ||--o{ EVENT_REVIEW_HISTORY : "thuc hien actorId"
    EVENT ||--o{ TICKET_TYPE : "hang ve mien phi"
    EVENT ||--o{ ATTENDEE : "ve da cap"
    ATTENDEE ||--o{ CHECK_IN_LOG : "lich su soat ve"

    ORGANIZATION { objectId _id PK
        string status
        boolean isActive }
    USER { objectId _id PK
        objectId organizationId FK "null voi super_admin toan cuc"
        string role
        boolean isActive }
    EVENT { objectId _id PK
        objectId organizationId FK
        string status "draft published ongoing completed cancelled"
        string reviewStatus "draft pending approved rejected"
        date submittedAt
        objectId submittedBy FK
        date reviewedAt
        objectId reviewedBy FK
        string reviewReason
        date cancelledAt
        objectId cancelledBy FK
        number __v }
    EVENT_REVIEW_HISTORY { string action
        objectId actorId FK
        date at
        string reason }
    TICKET_TYPE { objectId _id PK
        objectId eventId FK
        number price "0 khi ban"
        number quantityLimit
        number quantitySold }
    ATTENDEE { objectId _id PK
        objectId eventId FK
        objectId ticketTypeId FK
        string status }
    CHECK_IN_LOG { objectId _id PK
        objectId eventId FK
        objectId attendeeId FK
        string result }
```

`EVENT_REVIEW_HISTORY` là **mảng nhúng trong Event**, không phải collection riêng. Các liên kết tới User dùng ObjectId của người thực hiện. Admin toàn cục có thể không gắn với Organization; Organizer và Staff phải có tổ chức. `Event.status` thể hiện vòng đời tổ chức/công khai, `Event.reviewStatus` thể hiện quyết định kiểm duyệt. Hai trường tách riêng để lịch sử duyệt không bị nhầm với hủy hoặc kết thúc.

## Bất biến áp dụng ở API

- Chỉ Admin được đặt `reviewStatus=approved`, và việc duyệt sẽ chuyển `status=published` trong giao dịch MongoDB.
- Hồ sơ gửi duyệt phải có tổ chức đang hoạt động, ngày kết thúc trong tương lai, địa điểm, cổng hợp lệ và ít nhất một hạng vé miễn phí đang mở bán.
- Nhà tổ chức không thể tự công khai bằng trường `status`; chỉnh sửa hồ sơ/vé bị khóa khi chờ duyệt.
- Khi một vé đã phát, không được rút sự kiện về nháp để sửa cam kết đã bán/cấp; hủy có dấu vết và giữ lịch sử.
- Trang khách chỉ đọc sự kiện `approved` của tổ chức hoạt động; đăng ký/điểm danh kiểm tra lại điều kiện trong lúc ghi giao dịch.
- Mỗi lần gửi, rút, duyệt, từ chối lưu hành động/người/thời điểm/lý do trong `reviewHistory`. `__v` và `updatedAt` dùng để từ chối quyết định dựa trên hồ sơ đã cũ.

## Chuyển đổi dữ liệu hiện có

Script `server/scripts/migrate-event-review.js` chuyển sự kiện cũ sang bản nháp hoặc chờ duyệt, không tự gán Admin đã duyệt. Trước khi thay đổi đã lưu bản sao JSON trong `.db-backups` và backup MongoDB toàn bộ từ bước bật replica set. Sự kiện chờ duyệt phải được Admin kiểm tra thật trước khi hiển thị công khai. Không chỉnh trực tiếp `reviewStatus` trên DB để phục vụ trình diễn vì điều đó bỏ qua nhật ký kiểm duyệt.
