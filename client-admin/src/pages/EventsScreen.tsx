import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { ActionMenu } from '../components/ui/ActionMenu'
import { Toast } from '../components/ui/Toast'
import { EventStatusBadge } from '../components/ui/Badges'
import { TicketTypesModal } from '../components/events/TicketTypesModal'
import { CheckInWindowModal, effectiveWindow } from '../components/events/CheckInWindowModal'
import { AuthUser } from '../services/authService'
import { createEvent, deleteEvent, EventItem, getEventById, listEvents, reviewEvent, submitEvent, updateCheckInWindow, updateEvent, withdrawEvent } from '../services/eventService'
import { isSuperAdmin } from '../utils/rbac'
import { createTicketType, listTicketTypes, TicketTypeItem } from '../services/ticketTypeService'
import { API_BASE_URL } from '../services/api'

const attendeeOrigin = (import.meta.env.VITE_ATTENDEE_ORIGIN || (import.meta.env.DEV ? `${window.location.protocol}//${window.location.hostname}:8443` : window.location.origin)).replace(/\/$/, '')
function mediaUrl(value: string) {
  if (value.startsWith('/uploads/')) return API_BASE_URL.replace(/\/$/, '') + value
  if (value.startsWith('/assets/')) return attendeeOrigin + value
  return value
}

interface EventForm {
  name: string; description: string; banner: string; startAt: string; endAt: string; address: string
  latitude: string; longitude: string; radius: string; windowMinutes: string
  allowMultipleCheckIn: boolean; requireGeoFence: boolean; gates: Array<{ name: string; code: string }>
}
const newGate = (name: string) => ({ name, code: 'GATE_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase() })
const emptyForm = (): EventForm => ({ name: '', description: '', banner: '', startAt: '', endAt: '', address: '', latitude: '', longitude: '', radius: '200', windowMinutes: '60', allowMultipleCheckIn: false, requireGeoFence: false, gates: [newGate('Cổng chính')] })
const reviewLabels: Record<string, string> = { draft: 'Bản nháp', pending: 'Chờ Admin duyệt', approved: 'Đã duyệt', rejected: 'Cần chỉnh sửa' }
const actionLabels: Record<string, string> = { submitted: 'Gửi duyệt', approved: 'Admin duyệt', rejected: 'Admin từ chối', withdrawn: 'Rút về nháp' }
function toInputDate(value: string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function EventsScreen({ user }: { user: AuthUser }) {
  const admin = isSuperAdmin(user)
  const [events, setEvents] = useState<EventItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<EventItem | null>(null)
  const [ticketEvent, setTicketEvent] = useState<EventItem | null>(null)
  const [windowEvent, setWindowEvent] = useState<EventItem | null>(null)
  const [form, setForm] = useState<EventForm>(emptyForm)
  const [gateInput, setGateInput] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [reviewFilter, setReviewFilter] = useState(admin ? 'pending' : '')
  const [dossier, setDossier] = useState<EventItem | null>(null)
  const [dossierTickets, setDossierTickets] = useState<TicketTypeItem[]>([])
  const [reason, setReason] = useState('')
  function showToast(message: string, type: 'success' | 'error' = 'success') {
    setToast({ message, type }); setTimeout(() => setToast(null), 5000)
  }
  async function loadEvents() {
    setLoading(true); setError('')
    try {
      const response = await listEvents({ page, limit: 20, reviewStatus: reviewFilter || undefined })
      setEvents(response.data); setPages(Math.max(1, response.pagination.pages)); setTotal(response.pagination.total)
    } catch (err: any) { setError(err.message || 'Không thể tải sự kiện') }
    finally { setLoading(false) }
  }
  useEffect(() => { void loadEvents() }, [page, reviewFilter, user.id])
  function updateForm<K extends keyof EventForm>(key: K, value: EventForm[K]) { setForm(current => ({ ...current, [key]: value })) }
  function openEdit(event: EventItem) {
    setEditing(event)
    setForm({ name: event.name, description: event.description || '', banner: event.banner || '', startAt: toInputDate(event.startAt), endAt: toInputDate(event.endAt), address: event.location?.address || '', latitude: event.location?.geo ? String(event.location.geo.lat) : '', longitude: event.location?.geo ? String(event.location.geo.lng) : '', radius: String(event.location?.geoFenceRadiusMeters ?? 200), windowMinutes: String(event.settings?.checkInWindowMinutes ?? 60), allowMultipleCheckIn: !!event.settings?.allowMultipleCheckIn, requireGeoFence: !!event.settings?.requireGeoFence, gates: event.gates.map(gate => ({ name: gate.name, code: gate.code || newGate(gate.name).code })) })
    setGateInput(''); setShowForm(true)
  }
  async function saveEvent() {
    if (!form.name.trim() || !form.address.trim() || !form.startAt || !form.endAt || !form.gates.length || new Date(form.endAt) <= new Date(form.startAt)) {
      showToast('Nhập tên, địa điểm, cổng và thời gian kết thúc sau bắt đầu.', 'error'); return
    }
    const lat = Number(form.latitude), lng = Number(form.longitude), radius = Number(form.radius), windowMinutes = Number(form.windowMinutes)
    const hasCoordinates = !!(form.latitude.trim() || form.longitude.trim())
    if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(windowMinutes) || windowMinutes <= 0 || ((form.requireGeoFence || hasCoordinates) && (!form.latitude.trim() || !form.longitude.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180))) {
      showToast('Kiểm tra tọa độ, bán kính và thời gian mở cổng.', 'error'); return
    }
    setSaving(true)
    try {
      const payload: Partial<EventItem> = { name: form.name.trim(), description: form.description.trim(), banner: form.banner.trim(), status: 'draft', startAt: new Date(form.startAt).toISOString(), endAt: new Date(form.endAt).toISOString(), location: { ...editing?.location, address: form.address.trim(), ...(hasCoordinates ? { geo: { lat, lng } } : {}), geoFenceRadiusMeters: radius }, settings: { ...editing?.settings, allowMultipleCheckIn: form.allowMultipleCheckIn, requireGeoFence: form.requireGeoFence, qrTokenTTLMinutes: editing?.settings?.qrTokenTTLMinutes ?? 0, checkInWindowMinutes: windowMinutes }, gates: form.gates }
      if (editing) await updateEvent(editing._id, payload)
      else setTicketEvent(await createEvent(payload))
      setShowForm(false); showToast(editing ? 'Đã lưu bản nháp. Gửi duyệt khi hoàn tất.' : 'Đã tạo bản nháp. Thêm vé miễn phí rồi gửi duyệt.'); await loadEvents()
    } catch (err: any) { showToast(err.message || 'Không thể lưu', 'error') }
    finally { setSaving(false) }
  }
  async function action(operation: () => Promise<unknown>, message: string) {
    setSaving(true)
    try { await operation(); showToast(message); await loadEvents() }
    catch (err: any) { showToast(err.message || 'Không thể thực hiện', 'error'); await loadEvents() }
    finally { setSaving(false) }
  }
  async function duplicateEvent(event: EventItem) {
    let copy: EventItem | null = null
    await action(async () => {
      const start = Math.max(+new Date(event.startAt), Date.now() + 86400000)
      const duration = Math.max(+new Date(event.endAt) - +new Date(event.startAt), 3600000)
      const { name, description, banner, videoUrl, gallery, highlights, agenda, organizerInfo, tags, location, settings } = event
      copy = await createEvent({ name: name + ' — Bản sao', description, banner, videoUrl, gallery, highlights, agenda, organizerInfo, tags, location, settings, status: 'draft', startAt: new Date(start).toISOString(), endAt: new Date(start + duration).toISOString(), gates: event.gates.map(gate => newGate(gate.name)) })
      try {
        const tickets = (await listTicketTypes(event._id)).data.filter(ticket => ticket.price === 0 && ticket.isActive)
        for (const ticket of tickets) await createTicketType({ eventId: copy!._id, name: ticket.name, description: ticket.description, price: 0, quantityLimit: ticket.quantityLimit })
      } catch (err: any) { setTicketEvent(copy); throw new Error('Bản nháp đã tạo nhưng sao chép vé chưa xong: ' + err.message + '. Mở Vé để hoàn thiện.') }
    }, 'Đã sao chép nội dung và vé thành bản nháp mới; cần Admin duyệt riêng.')
  }
  async function viewDossier(event: EventItem) {
    setSaving(true)
    try {
      const [fresh, tickets] = await Promise.all([getEventById(event._id), listTicketTypes(event._id)])
      setDossier({ ...fresh, organizationName: event.organizationName }); setDossierTickets(tickets.data); setReason('')
    } catch (err: any) { showToast(err.message, 'error') }
    finally { setSaving(false) }
  }
  async function decide(decision: 'approved' | 'rejected') {
    if (!dossier) return
    if (decision === 'rejected' && !reason.trim()) { showToast('Ghi lý do để nhà tổ chức biết cần sửa gì.', 'error'); return }
    await action(async () => { await reviewEvent(dossier, decision, reason.trim()); setDossier(null) }, decision === 'approved' ? 'Đã duyệt. Sự kiện đã công khai và mở đăng ký.' : 'Đã từ chối và lưu lý do; nhà tổ chức có thể sửa rồi gửi lại.')
  }
  function cancel(event: EventItem) {
    if (window.confirm('Hủy “' + event.name + '”? Ngừng đăng ký và quét vé; giữ vé, lịch sử và người hủy.')) void action(() => deleteEvent(event._id), 'Đã hủy sự kiện và giữ lịch sử.')
  }
  return <div className="p-4 sm:p-6 space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-bold">{admin ? 'Duyệt sự kiện' : 'Sự kiện của tổ chức'}</h1><p className="text-sm text-[#48534E]">{total} sự kiện</p></div>
      <div className="flex items-center gap-2"><Button variant="secondary" disabled={loading || saving} onClick={() => void loadEvents()}>Tải lại</Button>{!admin && <Button onClick={() => { setEditing(null); setForm(emptyForm()); setGateInput(''); setShowForm(true) }}>+ Tạo sự kiện</Button>}</div>
    </header>
    {admin && <label className="flex items-center gap-3 text-sm">Hồ sơ<select aria-label="Lọc trạng thái duyệt" value={reviewFilter} onChange={e => { setReviewFilter(e.target.value); setPage(1) }} className="min-h-12 rounded-lg border border-[#E2DDD0] bg-[#FFFDF7] px-3"><option value="">Tất cả sự kiện</option>{Object.entries(reviewLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
    {error && <p role="alert" className="text-[#C63D3D]">{error}</p>}
    {loading ? <p role="status">Đang tải sự kiện…</p> : <div className="overflow-x-auto rounded-xl border border-[#E2DDD0] bg-[#FFFDF7]"><table className="w-full text-sm"><thead className="bg-[#F4F1E8]"><tr>{['Sự kiện', 'Thời gian / Địa điểm', 'Kiểm duyệt', 'Hoạt động', 'Thao tác'].map(label => <th key={label} className="p-4 text-left whitespace-nowrap">{label}</th>)}</tr></thead><tbody>{events.map(event => {
      const editable = ['draft', 'rejected'].includes(event.reviewStatus || 'draft') && !['cancelled', 'completed'].includes(event.status) && +new Date(event.endAt) > Date.now() && !event.stats.totalRegistered
      const withdrawable = ['pending', 'approved'].includes(event.reviewStatus || '') && !event.stats.totalRegistered && event.status !== 'cancelled' && +new Date(event.endAt) > Date.now()
      return <tr key={event._id} className="border-t border-[#E2DDD0] align-top"><td className="p-4 min-w-48"><strong>{event.name}</strong>{admin && <p className="text-xs mt-1">{event.organizationName || event.organizationId}</p>}<p className="text-xs mt-1">{event.stats.totalRegistered} vé · {event.stats.totalCheckedIn} người đã vào</p>{event.cancelledAt && <p className="text-xs text-[#C63D3D]">Hủy lúc {new Date(event.cancelledAt).toLocaleString('vi-VN')}</p>}</td><td className="p-4 min-w-48 text-xs"><p>{new Date(event.startAt).toLocaleString('vi-VN')}</p><p>đến {new Date(event.endAt).toLocaleString('vi-VN')}</p><p className="mt-2">{event.location?.address || 'Chưa có địa điểm'}</p>{(() => { const w = effectiveWindow(event); const now = Date.now(); const gate = ['cancelled', 'completed'].includes(event.status) ? { text: 'Đã đóng', cls: 'bg-[#ECE8DD] text-[#48534E]' } : now < w.opens ? { text: 'Chưa mở', cls: 'bg-[#FFF1D6] text-[#8A5A00]' } : now >= w.closes ? { text: 'Đã đóng', cls: 'bg-[#ECE8DD] text-[#48534E]' } : { text: 'Đang mở', cls: 'bg-[#DDF3E6] text-[#1F7A4D]' }; return <p className="mt-2 text-[#48534E]"><span className={'mr-2 inline-block rounded px-2 py-0.5 font-semibold ' + gate.cls}>Cổng: {gate.text}</span>Check-in: {new Date(w.opens).toLocaleString('vi-VN')} → {new Date(w.closes).toLocaleString('vi-VN')}</p> })()}</td><td className="p-4 min-w-40"><strong>{reviewLabels[event.reviewStatus || 'draft']}</strong>{event.reviewReason && <p className="mt-1 text-xs max-w-64 whitespace-pre-wrap">{event.reviewReason}</p>}</td><td className="p-4"><EventStatusBadge status={(['published', 'ongoing'].includes(event.status) && +new Date(event.endAt) <= Date.now() ? 'completed' : event.status === 'published' && +new Date(event.startAt) <= Date.now() ? 'ongoing' : event.status) as any} /></td><td className="p-4"><div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="secondary" disabled={saving} onClick={() => void viewDossier(event)}>Xem hồ sơ</Button>
        {!admin && editable && <><Button size="sm" variant="secondary" disabled={saving} onClick={() => openEdit(event)}>Sửa</Button><Button size="sm" disabled={saving} onClick={() => void action(() => submitEvent(event), 'Đã gửi Admin duyệt. Sự kiện chưa công khai.')}>Gửi duyệt</Button></>}
        {!admin && <Button size="sm" variant="secondary" disabled={saving} onClick={() => setTicketEvent(event)}>Vé</Button>}
        {!['cancelled', 'completed'].includes(event.status) && <Button size="sm" variant="secondary" disabled={saving} onClick={() => setWindowEvent(event)}>Giờ check-in</Button>}
        <ActionMenu disabled={saving} items={[
          ...(!admin ? [{ label: 'Sao chép sự kiện', onSelect: () => void duplicateEvent(event) }] : []),
          ...(!admin && withdrawable ? [{ label: 'Rút về nháp', onSelect: () => { if (window.confirm('Rút hồ sơ về nháp? Sự kiện ngừng hiển thị công khai và cần gửi duyệt lại.')) void action(() => withdrawEvent(event), 'Đã rút hồ sơ về nháp.') } }] : []),
          ...(event.status !== 'cancelled' ? [{ label: 'Hủy sự kiện', danger: true, onSelect: () => cancel(event) }] : []),
        ]} />
      </div></td></tr>
    })}{!events.length && <tr><td colSpan={5} className="p-8 text-center">Không có sự kiện trong danh sách này.</td></tr>}</tbody></table></div>}
    <div className="flex justify-between items-center"><Button variant="secondary" disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}>Trước</Button><span>Trang {page} / {pages}</span><Button variant="secondary" disabled={page >= pages || loading} onClick={() => setPage(p => p + 1)}>Sau</Button></div>
    <Modal open={showForm} onClose={() => { if (!saving) setShowForm(false) }} title={editing ? 'Sửa bản nháp' : 'Tạo bản nháp sự kiện'} width="max-w-2xl"><div className="space-y-4">
      <Input label="Tên sự kiện" value={form.name} onChange={v => updateForm('name', v)} />
      <Input label="Mô tả" value={form.description} onChange={v => updateForm('description', v)} />
      <Input label="Ảnh bìa (đường dẫn nội bộ hoặc HTTPS)" value={form.banner} onChange={v => updateForm('banner', v)} />
      <div className="grid sm:grid-cols-2 gap-3"><Input label="Bắt đầu" type="datetime-local" value={form.startAt} onChange={v => updateForm('startAt', v)} /><Input label="Kết thúc" type="datetime-local" value={form.endAt} onChange={v => updateForm('endAt', v)} /></div>
      <Input label="Địa điểm" value={form.address} onChange={v => updateForm('address', v)} />
      <Input label="Mở cổng trước giờ bắt đầu (phút)" type="number" value={form.windowMinutes} onChange={v => updateForm('windowMinutes', v)} />
      <div><label className="text-sm font-semibold" htmlFor="new-gate">Cổng vào</label><div className="flex gap-2 mt-2"><input id="new-gate" value={gateInput} onChange={e => setGateInput(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-[#E2DDD0] px-3 bg-[#FFFDF7]" /><Button variant="secondary" onClick={() => { if (gateInput.trim()) { updateForm('gates', [...form.gates, newGate(gateInput.trim())]); setGateInput('') } }}>Thêm cổng</Button></div><div className="flex flex-wrap gap-2 mt-2">{form.gates.map((gate, index) => <span key={gate.code} className="rounded-lg border border-[#E2DDD0] pl-3 text-sm">{gate.name}<button aria-label={'Xóa ' + gate.name} className="min-h-12 px-3" onClick={() => updateForm('gates', form.gates.filter((_, i) => i !== index))}>×</button></span>)}</div></div>
      <div className="grid sm:grid-cols-3 gap-3"><Input label="Vĩ độ" type="number" value={form.latitude} onChange={v => updateForm('latitude', v)} /><Input label="Kinh độ" type="number" value={form.longitude} onChange={v => updateForm('longitude', v)} /><Input label="Bán kính (mét)" type="number" value={form.radius} onChange={v => updateForm('radius', v)} /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allowMultipleCheckIn} onChange={e => updateForm('allowMultipleCheckIn', e.target.checked)} />Cho phép vào lại nhiều lần (vẫn đếm một người)</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.requireGeoFence} onChange={e => updateForm('requireGeoFence', e.target.checked)} />Yêu cầu vị trí khi quét QR</label>
      <Button disabled={saving} onClick={() => void saveEvent()} className="w-full min-h-12">{saving ? 'Đang lưu…' : 'Lưu bản nháp'}</Button>
    </div></Modal>
    <Modal open={!!dossier} onClose={() => { if (!saving) setDossier(null) }} title="Hồ sơ sự kiện" width="max-w-2xl">{dossier && <div className="space-y-4">
      <h2 className="text-xl font-bold">{dossier.name}</h2><p>{dossier.organizationName || 'Tổ chức quản lý sự kiện'}</p><p className="whitespace-pre-wrap">{dossier.description || 'Chưa có mô tả'}</p>
      {dossier.banner && <img src={mediaUrl(dossier.banner)} alt={'Ảnh bìa ' + dossier.name} className="w-full max-h-48 object-cover rounded-lg" />}
      {dossier.videoUrl && <p className="text-sm break-all">Video giới thiệu: <a href={mediaUrl(dossier.videoUrl)} target="_blank" rel="noopener noreferrer" className="underline">Xem video</a></p>}
      {!!dossier.gallery?.length && <section><h3 className="font-bold">Bộ ảnh</h3><div className="grid grid-cols-2 gap-2">{dossier.gallery.map((src, i) => <img key={i} src={mediaUrl(src)} alt={'Ảnh sự kiện ' + (i + 1)} className="w-full h-28 object-cover rounded-lg" />)}</div></section>}
      {!!dossier.tags?.length && <p className="text-sm">Chủ đề: {dossier.tags.join(', ')}</p>}
      {dossier.organizerInfo && <section className="text-sm"><h3 className="font-bold">Thông tin nhà tổ chức công khai</h3><p>{dossier.organizerInfo.name}</p><p>{dossier.organizerInfo.description}</p>{dossier.organizerInfo.logo && <img src={mediaUrl(dossier.organizerInfo.logo)} alt="Logo nhà tổ chức" className="h-16 object-contain" />}</section>}
      <dl className="text-sm space-y-2"><div><dt className="font-bold">Thời gian</dt><dd>{new Date(dossier.startAt).toLocaleString('vi-VN')} — {new Date(dossier.endAt).toLocaleString('vi-VN')}</dd></div><div><dt className="font-bold">Địa điểm</dt><dd>{dossier.location?.address}</dd></div><div><dt className="font-bold">Cổng vào</dt><dd>{dossier.gates.map(gate => gate.name).join(', ')}</dd></div><div><dt className="font-bold">Kiểm soát vé</dt><dd>Mở cổng trước {dossier.settings.checkInWindowMinutes} phút · {dossier.settings.allowMultipleCheckIn ? 'Cho phép vào lại' : 'Một lần vào'} · {dossier.settings.requireGeoFence ? 'Kiểm tra vị trí trong ' + dossier.location.geoFenceRadiusMeters + ' m' : 'Không yêu cầu vị trí'}</dd></div></dl>
      {!!dossier.highlights?.length && <ul className="list-disc pl-5">{dossier.highlights.map((item, i) => <li key={i}>{item}</li>)}</ul>}
      {!!dossier.agenda?.length && <section><h3 className="font-bold">Lịch trình</h3>{dossier.agenda.map((item, i) => <p key={i}>{item.time} · {item.title} {item.description}</p>)}</section>}
      <section><h3 className="font-bold">Hạng vé trình duyệt</h3>{dossierTickets.map(ticket => <p key={ticket._id} className="text-sm py-1">{ticket.name} · {ticket.price === 0 ? 'Miễn phí' : ticket.price + ' ₫ (chưa hỗ trợ)'} · {ticket.quantitySold}/{ticket.quantityLimit ?? 'không giới hạn'} vé · {ticket.description}</p>)}</section>
      <section><h3 className="font-bold">Lịch sử hồ sơ</h3>{dossier.reviewHistory?.map((entry, i) => <p key={i} className="text-xs py-1">{new Date(entry.at).toLocaleString('vi-VN')} · {actionLabels[entry.action] || entry.action} · {entry.reason || 'Không có ghi chú'}</p>)}</section>
      {admin && dossier.reviewStatus === 'pending' && dossier.status !== 'cancelled' && <div className="space-y-3 border-t border-[#E2DDD0] pt-4"><label className="text-sm font-semibold" htmlFor="review-reason">Nhận xét (bắt buộc khi từ chối)</label><textarea id="review-reason" maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} className="w-full rounded-lg border border-[#E2DDD0] p-3 bg-[#FFFDF7] min-h-24" /><div className="flex flex-wrap gap-3"><Button disabled={saving} onClick={() => void decide('approved')}>Duyệt và công khai</Button><Button variant="danger" disabled={saving || !reason.trim()} onClick={() => void decide('rejected')}>Từ chối, yêu cầu sửa</Button></div></div>}
    </div>}</Modal>
    <CheckInWindowModal event={windowEvent} saving={saving} onClose={() => setWindowEvent(null)} onSave={values => { const target = windowEvent; if (!target) return; void action(async () => { await updateCheckInWindow(target._id, values); setWindowEvent(null) }, 'Đã cập nhật giờ check-in.') }} />
    <TicketTypesModal event={ticketEvent} onClose={() => { setTicketEvent(null); void loadEvents() }} readOnly={admin} />
    {toast && <Toast message={toast.message} type={toast.type} />}
  </div>
}
