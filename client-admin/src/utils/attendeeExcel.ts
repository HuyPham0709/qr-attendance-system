import type { AttendeeItem } from '../services/attendeeService'

export function toAttendeeExcelRows(attendees: AttendeeItem[]) {
  return attendees.map((item, index) => ({
    STT: index + 1,
    ID: item._id,
    'Họ và tên': item.fullName,
    Email: item.email,
    'Số điện thoại': item.phone || '',
    'Loại vé': typeof item.ticketTypeId === 'object' ? (item.ticketTypeId as { name?: string })?.name || '' : '',
    'Trạng thái': item.status,
    'Phiên bản QR': item.qrVersion,
    'Thời gian điểm danh': item.checkIn?.checkInAt || '',
    'Cổng soát vé': item.checkIn?.gate || '',
  }))
}
