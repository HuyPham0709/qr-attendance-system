import test from 'node:test'
import assert from 'node:assert/strict'
import XLSX from 'xlsx'
import { toAttendeeExcelRows } from './attendeeExcel.ts'

test('Excel export retains import-compatible headers and all statuses', () => {
  const statuses = ['registered', 'checked_in', 'cancelled', 'no_show']
  const input = statuses.map((status, index) => ({
    _id: String(index), fullName: `Khách ${index}`, email: `test-${index}@example.test`,
    phone: '0900000000', ticketTypeId: { name: 'Vé miễn phí' }, status, qrVersion: 1,
    checkIn: { checkInAt: status === 'checked_in' ? '2026-09-28T12:00:00.000Z' : '', gate: status === 'checked_in' ? 'TEST_GATE' : '' }
  }))
  const sheet = XLSX.utils.json_to_sheet(toAttendeeExcelRows(input))
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Attendees')
  const parsed = XLSX.read(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' })
  const rows = XLSX.utils.sheet_to_json(parsed.Sheets.Attendees)
  assert.equal(rows.length, 4)
  assert.deepEqual(rows.map(row => row['Trạng thái']), statuses)
  for (const header of ['Họ và tên', 'Email', 'Số điện thoại', 'Loại vé', 'Phiên bản QR', 'Thời gian điểm danh', 'Cổng soát vé']) {
    assert.ok(Object.hasOwn(rows[1], header), header)
  }
  assert.equal(rows[1]['Cổng soát vé'], 'TEST_GATE')
})
