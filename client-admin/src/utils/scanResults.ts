export type ScanOutcome = 'success' | 'duplicate' | 'invalid_qr' | 'expired_qr' | 'wrong_geo' | 'revoked' | 'event_not_open' | 'failed'

export const scanResultLabels: Record<ScanOutcome, string> = {
  success: 'Thành công',
  duplicate: 'Trùng lượt quét',
  expired_qr: 'QR hết hạn',
  wrong_geo: 'Sai vị trí',
  revoked: 'Đã thu hồi',
  invalid_qr: 'QR không hợp lệ',
  event_not_open: 'Chưa mở / đã đóng cổng',
  failed: 'Lỗi hệ thống',
}

export function scanResultTone(result: string) {
  if (result === 'success') return 'border-[#16845B]/30 bg-[#EAF6F0] text-[#126B49]'
  if (['duplicate', 'wrong_geo', 'event_not_open'].includes(result)) return 'border-[#C97812]/30 bg-[#FDF4E7] text-[#9A560D]'
  return 'border-[#C63D3D]/30 bg-[#FCEEEE] text-[#B03232]'
}
