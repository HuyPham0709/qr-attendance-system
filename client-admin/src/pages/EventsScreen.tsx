import React, { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Toast } from '../components/ui/Toast'
import { EventStatusBadge } from '../components/ui/Badges'
import { TicketTypesModal } from '../components/events/TicketTypesModal'
import { AuthUser } from '../services/authService'
import { createEvent, deleteEvent, EventItem, listEvents, updateEvent } from '../services/eventService'
import { isSuperAdmin } from '../utils/rbac'
import { createTicketType, listTicketTypes } from '../services/ticketTypeService'

interface EventsScreenProps { user: AuthUser }

interface EventForm {
  name: string
  description: string
  startAt: string
  endAt: string
  address: string
  latitude: string
  longitude: string
  radius: string
  status: EventItem['status']
  allowMultipleCheckIn: boolean
  requireGeoFence: boolean
  qrTokenTTLMinutes: string
  gates: string[]
}

const emptyForm: EventForm = {
  name: '', description: '', startAt: '', endAt: '', address: '', latitude: '', longitude: '', radius: '200', status: 'draft',
  allowMultipleCheckIn: false, requireGeoFence: false, qrTokenTTLMinutes: '5', gates: ['Gate A - Main']
}

function toInputDate(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function newGateCode() {
  return `GATE_${crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`
}

export function EventsScreen({ user }: EventsScreenProps) {
  const readOnly = isSuperAdmin(user)
  const [events, setEvents] = useState<EventItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<EventItem | null>(null)
  const [ticketEvent, setTicketEvent] = useState<EventItem | null>(null)
  const [form, setForm] = useState<EventForm>(emptyForm)
  const [gateInput, setGateInput] = useState('')

  function showToast(message: string, type: 'success' | 'error' = 'success') {
    setToast({ message, type }); setTimeout(() => setToast(null), 3000)
  }

  async function loadEvents() {
    setLoading(true); setError('')
    try { const response = await listEvents({ limit: 100 }); setEvents(response.data) }
    catch (err: any) { setError(err.message || 'Không thể tải danh sách events') }
    finally { setLoading(false) }
  }

  useEffect(() => { loadEvents() }, [])

  function openCreate() {
    setEditing(null); setForm({ ...emptyForm, gates: [...emptyForm.gates] }); setGateInput(''); setShowForm(true)
  }

  function openEdit(event: EventItem) {
    setEditing(event)
    setForm({
      name: event.name, description: event.description || '', startAt: toInputDate(event.startAt), endAt: toInputDate(event.endAt),
      address: event.location?.address || '', latitude: event.location?.geo ? String(event.location.geo.lat) : '', longitude: event.location?.geo ? String(event.location.geo.lng) : '', radius: String(event.location?.geoFenceRadiusMeters ?? 200), status: event.status, allowMultipleCheckIn: Boolean(event.settings?.allowMultipleCheckIn),
      requireGeoFence: Boolean(event.settings?.requireGeoFence), qrTokenTTLMinutes: String(event.settings?.qrTokenTTLMinutes ?? 5),
      gates: event.gates?.map(gate => gate.name) || []
    })
    setGateInput(''); setShowForm(true)
  }

  function updateForm<K extends keyof EventForm>(key: K, value: EventForm[K]) {
    setForm(current => ({ ...current, [key]: value }))
  }

  async function saveEvent() {
    if (!form.name.trim() || !form.startAt || !form.endAt || !form.address.trim()) {
      showToast('Vui lòng nhập tên, thời gian và địa điểm event', 'error'); return
    }
    if (new Date(form.endAt) <= new Date(form.startAt)) {
      showToast('Thời gian kết thúc phải sau thời gian bắt đầu', 'error'); return
    }
    const latitude = Number(form.latitude)
    const longitude = Number(form.longitude)
    const radius = Number(form.radius)
    const hasCoordinates = Boolean(form.latitude.trim() || form.longitude.trim())
    if ((form.requireGeoFence || hasCoordinates) && (!form.latitude.trim() || !form.longitude.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 || !Number.isFinite(radius) || radius <= 0)) {
      showToast('Geo-fence cần tọa độ hợp lệ và bán kính lớn hơn 0', 'error'); return
    }
    setSaving(true)
    const payload: Partial<EventItem> = {
      name: form.name.trim(), description: form.description.trim(), status: form.status,
      startAt: new Date(form.startAt).toISOString(), endAt: new Date(form.endAt).toISOString(),
      location: { ...editing?.location, address: form.address.trim(), ...(form.latitude.trim() && form.longitude.trim() ? { geo: { lat: latitude, lng: longitude } } : {}), geoFenceRadiusMeters: radius > 0 ? radius : 200 },
      settings: { ...editing?.settings, allowMultipleCheckIn: form.allowMultipleCheckIn, requireGeoFence: form.requireGeoFence, qrTokenTTLMinutes: Math.max(0, Number(form.qrTokenTTLMinutes) || 0), checkInWindowMinutes: editing?.settings?.checkInWindowMinutes ?? 60 },
      gates: form.gates.filter(Boolean).map(name => ({ name, code: editing?.gates?.find(gate => gate.name === name)?.code || newGateCode() }))
    }
    try {
      if (editing) { await updateEvent(editing._id, payload); showToast('Đã cập nhật event') }
      else { const created = await createEvent(payload); setTicketEvent(created); showToast('Đã tạo sự kiện. Hãy thêm loại vé để khách có thể đăng ký.') }
      setShowForm(false); await loadEvents()
    } catch (err: any) { showToast(err.message || 'Không thể lưu event', 'error') }
    finally { setSaving(false) }
  }

  async function duplicateEvent(event: EventItem) {
    try {
      const startAt = new Date(event.startAt) > new Date() ? new Date(event.startAt) : new Date(Date.now() + 24 * 60 * 60 * 1000)
      const duration = Math.max(new Date(event.endAt).getTime() - new Date(event.startAt).getTime(), 60 * 60 * 1000)
      const copy = await createEvent({ name: `${event.name} - Copy`, description: event.description, status: 'draft', startAt: startAt.toISOString(), endAt: new Date(startAt.getTime() + duration).toISOString(), location: event.location, settings: event.settings, gates: event.gates.map(gate => ({ name: gate.name, code: newGateCode() })) })
      const sourceTickets = (await listTicketTypes(event._id)).data.filter(ticket => ticket.price === 0 && ticket.isActive)
      for (const ticket of sourceTickets) {
        await createTicketType({ eventId: copy._id, name: ticket.name, description: ticket.description, price: 0, quantityLimit: ticket.quantityLimit ?? 100 })
      }
      showToast(`Đã tạo bản sao nháp cùng ${sourceTickets.length} loại vé miễn phí`); await loadEvents()
    } catch (err: any) { showToast(err.message || 'Không thể duplicate event', 'error') }
  }

  async function removeEvent(event: EventItem) {
    if (!window.confirm(`Hủy sự kiện "${event.name}"? Trạng thái hủy và người thực hiện sẽ được lưu; sự kiện không còn hiển thị công khai.`)) return
    try { await deleteEvent(event._id); showToast('Đã hủy event'); await loadEvents() }
    catch (err: any) { showToast(err.message || 'Không thể hủy event', 'error') }
  }

  const ongoingCount = events.filter(event => event.status === 'ongoing').length

  return <div className="p-6 space-y-5">
    <div className="flex items-center justify-between"><div><h1 className="text-xl font-bold text-slate-900">Event Management</h1><p className="text-sm text-slate-500">{events.length} events · {ongoingCount} ongoing{readOnly && ' · Chỉ xem theo đặc tả phân quyền'}</p></div>{!readOnly && <Button variant="primary" onClick={openCreate}>+ Create Event</Button>}</div>
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      {loading && <div className="px-5 py-10 text-center text-sm text-slate-400">Đang tải events...</div>}
      {error && <div className="px-5 py-10 text-center text-sm text-red-500">{error}</div>}
      {!loading && !error && <table className="w-full text-sm"><thead><tr className="bg-slate-50 border-b border-slate-100">{['Event Name', ...(readOnly ? ['Organization'] : []), 'Start / End', 'Location', 'Gates', 'Status', ...(readOnly ? [] : ['Actions'])].map(header => <th key={header} className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">{header}</th>)}</tr></thead><tbody>{events.map(event => <tr key={event._id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60"><td className="px-5 py-4 font-semibold text-slate-800">{event.name}{event.status === 'cancelled' && <div className="text-xs font-normal text-red-700">Hủy {event.cancelledAt ? new Date(event.cancelledAt).toLocaleString('vi-VN') : '(trước khi bổ sung lịch sử)'}{event.cancelledBy && ` · bởi ${event.cancelledBy}`}</div>}</td>{readOnly && <td className="px-5 py-4 text-xs text-slate-600">{event.organizationId}</td>}<td className="px-5 py-4 text-xs text-slate-500 font-mono"><div>{new Date(event.startAt).toLocaleString('vi-VN')}</div><div className="text-slate-400">{new Date(event.endAt).toLocaleString('vi-VN')}</div></td><td className="px-5 py-4 text-xs text-slate-600 max-w-45 truncate">{event.location?.address || '--'}</td><td className="px-5 py-4"><span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">{event.gates?.length || 0}</span></td><td className="px-5 py-4"><EventStatusBadge status={event.status as any} /></td>{!readOnly && <td className="px-5 py-4"><div className="flex items-center gap-1">{event.status !== 'cancelled' && <button onClick={() => openEdit(event)} className="px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium">Edit</button>}<button onClick={() => setTicketEvent(event)} className="px-2.5 py-1.5 text-xs text-[#14211D] hover:bg-[#EAF6F0] rounded-lg font-semibold">Vé bán</button><button onClick={() => duplicateEvent(event)} className="px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium">Duplicate</button>{event.status !== 'cancelled' && <button onClick={() => removeEvent(event)} className="px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded-lg font-medium">Cancel</button>}</div></td>}</tr>)}{events.length === 0 && <tr><td colSpan={readOnly ? 6 : 6} className="px-5 py-10 text-center text-sm text-slate-400">No events found.</td></tr>}</tbody></table>}
    </div>
    {!readOnly && <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Event' : 'Create New Event'} width="max-w-2xl"><div className="space-y-5"><Input label="Event Title" value={form.name} onChange={value => updateForm('name', value)} placeholder="TechSummit 2026" /><Input label="Description" value={form.description} onChange={value => updateForm('description', value)} placeholder="Event description" /><div className="grid grid-cols-2 gap-3"><Input label="Start Date & Time" type="datetime-local" value={form.startAt} onChange={value => updateForm('startAt', value)} /><Input label="End Date & Time" type="datetime-local" value={form.endAt} onChange={value => updateForm('endAt', value)} /></div><Input label="Venue Address" value={form.address} onChange={value => updateForm('address', value)} placeholder="Venue address" /><div className="grid grid-cols-2 gap-3"><div><label className="block text-sm font-medium text-slate-700 mb-1.5">Status</label><select value={form.status} onChange={event => updateForm('status', event.target.value as EventItem['status'])} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 bg-white"><option value="draft">Draft</option><option value="published">Published</option><option value="ongoing">Ongoing</option><option value="completed">Completed</option></select></div><Input label="QR TTL (minutes)" type="number" value={form.qrTokenTTLMinutes} onChange={value => updateForm('qrTokenTTLMinutes', value)} /></div><div><label className="block text-sm font-medium text-slate-700 mb-1.5">Gates</label><div className="flex gap-2"><input value={gateInput} onChange={event => setGateInput(event.target.value)} placeholder="Gate name" className="flex-1 px-3 py-2.5 text-sm border border-slate-200 rounded-lg" /><Button variant="secondary" size="sm" onClick={() => { if (gateInput.trim()) { updateForm('gates', [...form.gates, gateInput.trim()]); setGateInput('') } }}>Add</Button></div><div className="flex flex-wrap gap-2 mt-2">{form.gates.map((gate, index) => <span key={`${gate}-${index}`} className="px-3 py-1 bg-slate-100 rounded-full text-xs text-slate-700">{gate}<button className="ml-2 text-slate-400" onClick={() => updateForm('gates', form.gates.filter((_, itemIndex) => itemIndex !== index))}>x</button></span>)}</div></div><div className="grid grid-cols-3 gap-3"><Input label="Latitude" type="number" value={form.latitude} onChange={value => updateForm('latitude', value)} /><Input label="Longitude" type="number" value={form.longitude} onChange={value => updateForm('longitude', value)} /><Input label="Geo radius (m)" type="number" value={form.radius} onChange={value => updateForm('radius', value)} /></div><div className="space-y-2"><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.allowMultipleCheckIn} onChange={event => updateForm('allowMultipleCheckIn', event.target.checked)} /> Allow multiple check-in</label><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.requireGeoFence} onChange={event => updateForm('requireGeoFence', event.target.checked)} /> Require geo-fence check</label></div><div className="flex gap-2"><Button variant="secondary" onClick={() => setShowForm(false)} className="flex-1">Cancel</Button><Button variant="primary" disabled={saving} onClick={saveEvent} className="flex-1">{saving ? 'Saving...' : 'Save Event'}</Button></div></div></Modal>}
    {toast && <Toast message={toast.message} type={toast.type} />}
    <TicketTypesModal event={ticketEvent} onClose={() => setTicketEvent(null)} />
  </div>
}
