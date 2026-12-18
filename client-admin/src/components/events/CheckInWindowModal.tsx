import { useEffect, useState } from 'react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { EventItem } from '../../services/eventService'

const toInput = (value?: string | null) => {
  if (!value) return ''
  const d = new Date(value)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const fmt = (ms: number) => new Date(ms).toLocaleString('vi-VN')

export interface CheckInWindowValues { checkInWindowMinutes: number; checkInOpensAt: string | null; checkInClosesAt: string | null }

/** Cửa sổ check-in thực tế mà server sẽ áp dụng (khớp checkInWindow() ở server). */
export function effectiveWindow(event: EventItem, v?: CheckInWindowValues) {
  const minutes = v?.checkInWindowMinutes ?? event.settings?.checkInWindowMinutes ?? 60
  const opensAt = v ? v.checkInOpensAt : event.settings?.checkInOpensAt
  const closesAt = v ? v.checkInClosesAt : event.settings?.checkInClosesAt
  return {
    opens: opensAt ? +new Date(opensAt) : +new Date(event.startAt) - minutes * 60000,
    closes: closesAt ? +new Date(closesAt) : +new Date(event.endAt),
  }
}

export function CheckInWindowModal({ event, saving, onClose, onSave }: {
  event: EventItem | null
  saving: boolean
  onClose: () => void
  onSave: (values: CheckInWindowValues) => void
}) {
  const [minutes, setMinutes] = useState('60')
  const [opensAt, setOpensAt] = useState('')
  const [closesAt, setClosesAt] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!event) return
    setMinutes(String(event.settings?.checkInWindowMinutes ?? 60))
    setOpensAt(toInput(event.settings?.checkInOpensAt))
    setClosesAt(toInput(event.settings?.checkInClosesAt))
    setError('')
  }, [event])

  if (!event) return <Modal open={false} onClose={onClose} title="Giờ check-in"><span /></Modal>

  const values: CheckInWindowValues = {
    checkInWindowMinutes: Number(minutes),
    checkInOpensAt: opensAt ? new Date(opensAt).toISOString() : null,
    checkInClosesAt: closesAt ? new Date(closesAt).toISOString() : null,
  }
  const preview = effectiveWindow(event, values)
  const now = Date.now()
  const state = now < preview.opens ? 'Chưa mở' : now >= preview.closes ? 'Đã đóng' : 'Đang mở'
  const stateColor = state === 'Đang mở' ? 'text-[#1F7A4D]' : 'text-[#C63D3D]'
  const input = 'mt-1 w-full min-h-12 rounded-lg border border-[#E2DDD0] px-3 bg-[#FFFDF7]'

  function submit() {
    if (!Number.isFinite(values.checkInWindowMinutes) || values.checkInWindowMinutes <= 0) return setError('Số phút mở sớm phải lớn hơn 0.')
    if (preview.closes <= preview.opens) return setError('Giờ đóng cổng phải sau giờ mở cổng.')
    setError('')
    onSave(values)
  }

  return (
    <Modal open onClose={() => { if (!saving) onClose() }} title={`Giờ check-in — ${event.name}`} width="max-w-xl">
      <div className="space-y-4">
        <p className="text-sm text-[#48534E]">Chỉnh giờ mở/đóng cổng quét vé. Không làm thay đổi thời gian sự kiện đã công bố và không cần gửi duyệt lại.</p>
        <div className="rounded-lg border border-[#E2DDD0] bg-[#F4F1E8] p-3 text-sm space-y-1">
          <p>Sự kiện: {fmt(+new Date(event.startAt))} → {fmt(+new Date(event.endAt))}</p>
          <p>Cổng check-in: <strong>{fmt(preview.opens)}</strong> → <strong>{fmt(preview.closes)}</strong></p>
          <p>Trạng thái theo cấu hình này: <strong className={stateColor}>{state}</strong></p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={saving} onClick={() => { setOpensAt(toInput(new Date().toISOString())); if (closesAt && +new Date(closesAt) <= Date.now()) setClosesAt('') }}>Mở cổng ngay</Button>
          <Button variant="secondary" disabled={saving} onClick={() => setClosesAt(toInput(new Date(Date.now() + 8 * 3600000).toISOString()))}>Đóng sau 8 giờ</Button>
          <Button variant="secondary" disabled={saving} onClick={() => { setOpensAt(''); setClosesAt('') }}>Về mặc định</Button>
        </div>

        <label className="block text-sm font-semibold">Mở cổng sớm hơn giờ bắt đầu (phút)
          <input type="number" min={1} value={minutes} onChange={e => setMinutes(e.target.value)} className={input} />
          <span className="block text-xs font-normal text-[#48534E] mt-1">Chỉ dùng khi không đặt giờ mở cổng cụ thể bên dưới.</span>
        </label>
        <label className="block text-sm font-semibold">Giờ mở cổng cụ thể (tùy chọn)
          <input type="datetime-local" value={opensAt} onChange={e => setOpensAt(e.target.value)} className={input} />
        </label>
        <label className="block text-sm font-semibold">Giờ đóng cổng cụ thể (tùy chọn, mặc định là giờ kết thúc sự kiện)
          <input type="datetime-local" value={closesAt} onChange={e => setClosesAt(e.target.value)} className={input} />
        </label>

        {error && <p role="alert" className="text-sm text-[#C63D3D]">{error}</p>}
        <Button disabled={saving} onClick={submit} className="w-full min-h-12">{saving ? 'Đang lưu…' : 'Lưu giờ check-in'}</Button>
      </div>
    </Modal>
  )
}
