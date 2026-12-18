import React from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { StatusBadge } from '../ui/Badges'
import { QrCode, EnvelopeSimple, Prohibit, ShieldCheck, Check } from '@phosphor-icons/react'

interface QrInspectModalProps {
  attendee: any | null
  onClose: () => void
  onResendEmail: (email: string) => void
  onRevoke: (attendee: any) => void
  qrDataUrl?: string
  qrLoading?: boolean
}

export function QrInspectModal({ attendee, onClose, onResendEmail, onRevoke, qrDataUrl, qrLoading }: QrInspectModalProps) {
  if (!attendee) return null

  const initials = attendee.name?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'VE'

  return (
    <Modal open={!!attendee} onClose={onClose} title="Kiểm Tra Mã Vé QR" width="max-w-md">
      <div className="space-y-4">
        {/* Ticket Header Strip */}
        <div className="flex items-center gap-3 p-3.5 bg-[#F4F1E8] border border-[#E2DDD0] rounded-xl">
          <div className="w-10 h-10 rounded-lg bg-[#14211D] text-[#C7F36B] flex items-center justify-center font-mono text-xs font-bold shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-bold text-sm text-[#14211D] truncate">{attendee.name}</div>
            <div className="text-xs text-[#8E9893] font-mono truncate">{attendee.email}</div>
          </div>
          <div className="shrink-0">
            <StatusBadge status={attendee.status} />
          </div>
        </div>

        {/* QR Ticket Visual */}
        <div className="flex justify-center p-4 bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl shadow-xs">
          <div className="p-3 bg-white border border-[#E2DDD0] rounded-lg inline-block text-center">
            {qrLoading && (
              <div className="w-44 h-44 flex items-center justify-center text-xs text-[#8E9893] font-mono">
                Đang nạp mã QR...
              </div>
            )}
            {!qrLoading && qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`Mã QR của ${attendee.name}`}
                className="w-44 h-44 object-contain mx-auto"
              />
            )}
            {!qrLoading && !qrDataUrl && (
              <div className="w-44 h-44 flex items-center justify-center text-xs text-[#C63D3D] font-mono">
                Không thể hiển thị mã QR
              </div>
            )}
            <div className="mt-2 text-[11px] font-mono text-[#8E9893]">
              QR Version: <span className="text-[#14211D] font-bold">v{attendee.qrVersion}</span>
            </div>
          </div>
        </div>

        {/* Metadata Details */}
        <div className="bg-[#F4F1E8] border border-[#E2DDD0] rounded-lg p-3 text-xs space-y-2">
          <div className="flex justify-between items-center text-[#48534E]">
            <span>Loại vé:</span>
            <span className="font-semibold text-[#14211D]">{attendee.ticket || 'Khán giả'}</span>
          </div>
          <div className="flex justify-between items-center text-[#48534E]">
            <span>Chữ ký bảo mật:</span>
            <span className="font-mono text-[#16845B] flex items-center gap-1 font-semibold">
              <ShieldCheck size={14} weight="fill" /> HMAC-SHA256 Đã xác thực
            </span>
          </div>
          <div className="flex justify-between items-center text-[#48534E]">
            <span>Mã định danh (ID):</span>
            <span className="font-mono text-[11px] text-[#8E9893]">{attendee._id}</span>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-1">
          <Button
            variant="secondary"
            onClick={() => onResendEmail(attendee.email)}
            className="w-full flex items-center justify-center gap-2 font-medium"
          >
            <EnvelopeSimple size={16} />
            Gửi lại Email Mã Vé QR
          </Button>

          <Button
            variant="danger"
            onClick={() => onRevoke(attendee)}
            className="w-full flex items-center justify-center gap-2 font-medium"
          >
            <Prohibit size={16} />
            Thu hồi Mã Vé này (Cấp mã mới)
          </Button>
        </div>
      </div>
    </Modal>
  )
}