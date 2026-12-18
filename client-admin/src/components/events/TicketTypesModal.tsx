import { useEffect, useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { createTicketType, deleteTicketType, listTicketTypes, TicketTypeItem, updateTicketType } from '../../services/ticketTypeService'
import type { EventItem } from '../../services/eventService'

export function TicketTypesModal({ event, onClose, readOnly = false }: { event: EventItem | null; onClose: () => void; readOnly?: boolean }) {
  const ended = event ? +new Date(event.endAt) <= Date.now() : false;
  const locked = readOnly || ended || ['pending', 'approved'].includes(event?.reviewStatus || '') || ['completed', 'cancelled'].includes(event?.status || '');
  const canStop = !readOnly && !ended && event?.reviewStatus !== 'pending' && !['completed', 'cancelled'].includes(event?.status || '');
  const [tickets, setTickets] = useState<TicketTypeItem[]>([])
  const [editing, setEditing] = useState<TicketTypeItem | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('0')
  const [limit, setLimit] = useState('100')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function refresh(id: string) {
    try { setTickets((await listTicketTypes(id)).data); setError('') }
    catch (err: any) { setError(err.message || 'Không thể tải loại vé') }
  }

  useEffect(() => {
    if (event) { void refresh(event._id); setEditing(null); setName(''); setDescription(''); setPrice('0'); setLimit('100') }
  }, [event?._id])

  function startEdit(ticket: TicketTypeItem) {
    setEditing(ticket); setName(ticket.name); setDescription(ticket.description || '')
    setPrice('0'); setLimit(String(ticket.quantityLimit ?? 100))
  }

  async function save() {
    if (!event) return
    const amount = Number(price)
    const capacity = Number(limit)
    if (!name.trim() || amount !== 0 || !Number.isInteger(capacity) || capacity < 1 || (editing && capacity < editing.quantitySold)) {
      setError('Hiện chỉ hỗ trợ vé miễn phí. Nhập tên và số lượng nguyên lớn hơn hoặc bằng số đã phát.'); return
    }
    setBusy(true); setError('')
    try {
      const data = { name: name.trim(), description: description.trim(), price: amount, quantityLimit: capacity }
      if (editing) await updateTicketType(editing._id, data)
      else await createTicketType({ ...data, eventId: event._id })
      setEditing(null); setName(''); setDescription(''); setPrice('0'); setLimit('100')
      await refresh(event._id)
    } catch (err: any) { setError(err.message || 'Không thể lưu loại vé') }
    finally { setBusy(false) }
  }

  async function remove(ticket: TicketTypeItem) {
    if (!event || !window.confirm(`Ngừng bán vé "${ticket.name}"? Vé đã phát hành vẫn được giữ.`)) return
    setBusy(true)
    try { await deleteTicketType(ticket._id); await refresh(event._id) }
    catch (err: any) { setError(err.message || 'Không thể ngừng bán vé') }
    finally { setBusy(false) }
  }

  return <Modal open={!!event} onClose={onClose} title={`Loại vé · ${event?.name || ''}`} width="max-w-2xl">
    <div className="space-y-4">
      <p className="text-sm text-[#48534E]">{locked ? 'Hạng vé đã gửi duyệt được giữ nguyên. Nhà tổ chức có thể ngừng bán vé sau khi được duyệt; vé đã phát vẫn được giữ.' : 'Thêm hạng vé miễn phí trước khi gửi Admin duyệt.'}</p>
      <div className="space-y-2">{tickets.map(ticket => <div key={ticket._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2DDD0] p-3 text-sm">
        <div><strong>{ticket.name}</strong><div className="text-xs text-[#48534E]">{ticket.price.toLocaleString('vi-VN')} ₫ · {ticket.quantitySold}/{ticket.quantityLimit ?? '∞'} vé{ticket.price > 0 ? ' · Vé cũ chưa hỗ trợ thanh toán' : ''}</div></div>
        <div className="flex gap-2">{!locked && ticket.price === 0 && <Button variant="secondary" size="sm" onClick={() => startEdit(ticket)}>Sửa</Button>}{canStop && <Button variant="secondary" size="sm" onClick={() => remove(ticket)} disabled={busy}>Ngừng bán</Button>}</div>
      </div>)}</div>
      {!locked && <div className="border-t border-[#E2DDD0] pt-4 space-y-3">
        <strong className="text-sm">{editing ? 'Sửa loại vé' : 'Thêm loại vé'}</strong>
        <Input label="Tên loại vé" value={name} onChange={setName} placeholder="Vé thường" />
        <Input label="Mô tả" value={description} onChange={setDescription} />
        <div className="grid grid-cols-2 gap-3"><div className="text-sm rounded-lg border border-[#E2DDD0] p-3">Giá vé: <strong>Miễn phí</strong><div className="text-xs text-[#8E9893]">Vé trả phí chưa mở bán</div></div><Input label="Số lượng" type="number" value={limit} onChange={setLimit} /></div>
        {error && <p role="alert" className="text-sm text-[#C63D3D]">{error}</p>}
        <div className="flex justify-end gap-2">{editing && <Button variant="secondary" onClick={() => { setEditing(null); setName(''); setDescription(''); setPrice('0'); setLimit('100') }}>Bỏ sửa</Button>}<Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Thêm loại vé'}</Button></div>
      </div>}
      {locked && error && <p role="alert" className="text-sm text-[#C63D3D]">{error}</p>}
    </div>
  </Modal>
}
