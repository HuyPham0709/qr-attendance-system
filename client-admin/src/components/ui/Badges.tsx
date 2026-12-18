import React from 'react'
import { StatusBadgeType, EventStatus, ScanResult } from '../../types'
import { CheckCircle, Clock, XCircle, WarningCircle, EyeSlash } from '@phosphor-icons/react'
import { ScanOutcome, scanResultLabels, scanResultTone } from '../../utils/scanResults'

export function ScanOutcomeBadge({ result }: { result: ScanOutcome }) {
  const Icon = result === 'success' ? CheckCircle : ['duplicate', 'wrong_geo', 'event_not_open'].includes(result) ? WarningCircle : XCircle
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${scanResultTone(result)}`}>
      <Icon size={13} weight="fill" aria-hidden="true" className="shrink-0" />
      <span>{scanResultLabels[result] || 'Kết quả chưa xác định'}</span>
    </span>
  )
}

export function StatusBadge({ status }: { status: StatusBadgeType }) {
  const raw = String(status || '')
  const key = raw.toLowerCase().replace(/[^a-z]/g, '')

  const map: Record<string, { label: string; bg: string; text: string; icon: React.ReactNode }> = {
    checkedin: { label: 'Đã điểm danh', bg: 'bg-[#EAF6F0] border-[#16845B]/30', text: 'text-[#16845B]', icon: <CheckCircle size={13} weight="fill" /> },
    registered: { label: 'Đã đăng ký', bg: 'bg-[#F4F1E8] border-[#8E9893]/40', text: 'text-[#48534E]', icon: <Clock size={13} weight="bold" /> },
    revoked: { label: 'Đã thu hồi', bg: 'bg-[#FCEEEE] border-[#C63D3D]/30', text: 'text-[#C63D3D]', icon: <XCircle size={13} weight="fill" /> },
    offlinepending: { label: 'Chờ đồng bộ', bg: 'bg-[#FDF4E7] border-[#C97812]/30', text: 'text-[#C97812]', icon: <WarningCircle size={13} weight="fill" /> },
    noshow: { label: 'Vắng mặt', bg: 'bg-[#ECE8DD] border-[#8E9893]/30', text: 'text-[#8E9893]', icon: <EyeSlash size={13} weight="bold" /> },
  }

  const badge = map[key] || { label: raw, bg: 'bg-[#F4F1E8] border-[#E2DDD0]', text: 'text-[#14211D]', icon: null }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${badge.bg} ${badge.text}`}>
      {badge.icon}
      <span>{badge.label}</span>
    </span>
  )
}

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const raw = String(status || '')
  const key = raw.toLowerCase()
  const map: Record<string, { label: string; bg: string; text?: string }> = {
    ongoing: { label: 'Đang diễn ra', bg: 'bg-[#C7F36B] text-[#14211D] border-[#14211D]/15' },
    published: { label: 'Đã công bố', bg: 'bg-[#14211D] text-[#FFFDF7] border-transparent' },
    draft: { label: 'Bản nháp', bg: 'bg-[#ECE8DD] text-[#48534E] border-[#D5CEBD]' },
    completed: { label: 'Đã kết thúc', bg: 'bg-[#EAF6F0] text-[#16845B] border-[#16845B]/20' },
    cancelled: { label: 'Đã huỷ', bg: 'bg-[#FCEEEE] text-[#C63D3D] border-[#C63D3D]/20' },
  }
  const item = map[key] || { label: raw, bg: 'bg-[#ECE8DD] text-[#48534E] border-[#D5CEBD]' }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider border ${item.bg}`}>
      {item.label}
    </span>
  )
}

export function ScanResultBadge({ result }: { result: ScanResult }) {
  const map: Record<string, { label: string; bg: string; text?: string }> = {
    'Success': { label: 'Thành công', bg: 'bg-[#EAF6F0] text-[#16845B] border-[#16845B]/30' },
    'Duplicate': { label: 'Quét trùng', bg: 'bg-[#FDF4E7] text-[#C97812] border-[#C97812]/30' },
    'Expired QR': { label: 'QR hết hạn', bg: 'bg-[#FCEEEE] text-[#C63D3D] border-[#C63D3D]/30' },
    'Wrong Geo': { label: 'Sai vị trí', bg: 'bg-[#ECE8DD] text-[#48534E] border-[#8E9893]/30' },
    'Revoked': { label: 'Đã thu hồi', bg: 'bg-[#FCEEEE] text-[#C63D3D] border-[#C63D3D]/30' },
  }
  const item = map[result] || { label: result, bg: 'bg-[#ECE8DD] text-[#48534E] border-[#8E9893]/30' }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${item.bg}`}>
      {item.label}
    </span>
  )
}
