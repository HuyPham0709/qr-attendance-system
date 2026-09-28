# Hướng dẫn cài UI/UX stack cho QR Attendance System

Repo gốc không phải npm workspace; mỗi client có `package.json` và lockfile riêng. Vì vậy chạy lệnh trong đúng thư mục client. Không clone nguyên các repository UI vào dự án. Các repo GitHub dùng để đọc tài liệu/tham khảo; mã runtime được cài từ npm.

## 1. Stack được chọn

| Package | Dùng cho | Client |
|---|---|---|
| `radix-ui` | Dialog, DropdownMenu, Popover, Tabs, Tooltip, focus/keyboard | Admin, Attendee, Scanner |
| `@tanstack/react-table` | Bảng admin có sort/filter/pagination | Admin |
| `@phosphor-icons/react` | Một icon family thống nhất | Cả ba |
| `motion` | Chuyển bước/reveal có mục đích | Admin, Attendee |

Không cài cả Radix và React Aria trong cùng đợt. Không dùng theme mặc định của shadcn/ui vì mục tiêu là xây visual language riêng.

## 2. Lệnh cài đặt

Mở PowerShell tại `D:\QLDA\qr-attendance-system`.

### Client Admin

```powershell
Set-Location .\client-admin
npm install radix-ui @tanstack/react-table @phosphor-icons/react motion
npx tsc --noEmit
npm run build
Set-Location ..
```

### Client Attendee

```powershell
Set-Location .\client-atten
npm install radix-ui @phosphor-icons/react motion
npx tsc --noEmit
npm run build
Set-Location ..
```

### Client Scanner

```powershell
Set-Location .\client-scanner
npm install radix-ui @phosphor-icons/react
npx tsc --noEmit
npm run build
Set-Location ..
```

Scanner ưu tiên CSS transition để giữ camera mượt. Chỉ cài `motion` tại scanner khi đã có một tương tác cụ thể cần thư viện này.

## 3. Cách import đúng

Radix hỗ trợ umbrella package và tree-shaking:

```tsx
import { Dialog, DropdownMenu, Tooltip } from 'radix-ui'
```

TanStack Table là headless; dự án tự render bảng và style bằng token riêng:

```tsx
import { getCoreRowModel, useReactTable } from '@tanstack/react-table'
```

Phosphor hỗ trợ tree-shaking. Chỉ import icon dùng thật:

```tsx
import { QrCodeIcon, UsersThreeIcon, WarningIcon } from '@phosphor-icons/react'
```

Motion cho React import từ `motion/react`:

```tsx
import { motion, useReducedMotion } from 'motion/react'
```

## 4. Thứ tự áp dụng

1. Tạo CSS design tokens và typography trước.
2. Chuẩn hóa `Button`, `Input`, `Badge`, `Surface`, `EmptyState` đang có.
3. Thay modal/menu/tab thủ công bằng Radix ở màn hình đang sửa.
4. Chuyển bảng Events/Attendees sang TanStack Table.
5. Thay icon rời/emoji bằng Phosphor.
6. Thêm Motion sau khi layout đã ổn định; luôn xử lý `prefers-reduced-motion`.

## 5. Kiểm tra sau khi cài

```powershell
git diff -- client-admin/package.json client-admin/package-lock.json `
  client-atten/package.json client-atten/package-lock.json `
  client-scanner/package.json client-scanner/package-lock.json
```

Xác nhận mỗi package xuất hiện đúng client. Sau đó chạy typecheck/build từng client. Không chạy `npm install` ở root vì root không quản lý ba app như workspace.

## 6. Repository và tài liệu chính thức

- Radix Primitives: https://github.com/radix-ui/primitives
- TanStack Table: https://github.com/TanStack/table
- Phosphor React: https://github.com/phosphor-icons/react
- Motion: https://github.com/motiondivision/motion
