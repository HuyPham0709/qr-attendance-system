import React, { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Toast } from '../components/ui/Toast'
import { SearchIcon } from '../components/ui/Icons'
import { ExportReportModal, ExportOptions } from '../components/audit/ExportReportModal'
import { ImportReportModal } from '../components/audit/ImportReportModal'
import { AuthUser } from '../services/authService'
import { AuditLogItem, downloadAuditReport, listAuditLogs } from '../services/auditService'
import { EventItem, listEvents } from '../services/eventService'
import { assignEvents, createUser, listUsers, updateUser, UserItem } from '../services/userService'
import { isSuperAdmin } from '../utils/rbac'
import { scanResultLabels as resultLabels, scanResultTone as resultTone } from '../utils/scanResults'

interface StaffAuditScreenProps { user: AuthUser }

export function StaffAuditScreen({ user }: StaffAuditScreenProps) {
  const superAdmin = isSuperAdmin(user)
  const [tab, setTab] = useState<'staff' | 'audit'>(superAdmin ? 'audit' : 'staff')
  const [staff, setStaff] = useState<UserItem[]>([])
  const [events, setEvents] = useState<EventItem[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([])
  const [auditPage, setAuditPage] = useState(1)
  const [auditPages, setAuditPages] = useState(1)
  const [auditTotal, setAuditTotal] = useState(0)
  const [result, setResult] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showExport, setShowExport] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [showInvite, setShowInvite] = useState(false)
  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [invitePassword, setInvitePassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [assignmentOpen, setAssignmentOpen] = useState<string | null>(null)
  const [assigningId, setAssigningId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  function showToast(message: string, type: 'success' | 'error' = 'success') {
    setToast({ message, type }); setTimeout(() => setToast(null), 3000)
  }

  useEffect(() => {
    setLoading(true); setError('')
    Promise.all([
      listEvents({ limit: 100 }),
      tab === 'staff' && !superAdmin ? listUsers({ role: 'scanner_staff', limit: 100, includeInactive: true }) : Promise.resolve(null),
      tab === 'audit' || superAdmin ? listAuditLogs({ page: auditPage, limit: 20, result: result || undefined, search: search.trim() || undefined }) : Promise.resolve(null),
    ]).then(([eventResponse, staffResponse, auditResponse]) => {
      setEvents(eventResponse.data)
      if (staffResponse) setStaff(staffResponse.data)
      if (auditResponse) { setAuditLogs(auditResponse.data); setAuditPages(auditResponse.pagination.pages); setAuditTotal(auditResponse.pagination.total) }
    }).catch(err => setError(err.message || 'Không thể tải dữ liệu'))
      .finally(() => setLoading(false))
  }, [tab, superAdmin, auditPage, result, search])

  const visibleAuditLogs = auditLogs

  async function inviteStaff() {
    if (!inviteName.trim() || !inviteEmail.trim() || invitePassword.length < 6) return
    setSaving(true)
    try {
      await createUser({ name: inviteName.trim(), email: inviteEmail.trim(), password: invitePassword, role: 'scanner_staff' })
      setShowInvite(false); setInviteName(''); setInviteEmail(''); setInvitePassword(''); showToast('Đã tạo tài khoản Scanner Staff')
      const response = await listUsers({ role: 'scanner_staff', limit: 100, includeInactive: true }); setStaff(response.data)
    } catch (err: any) { showToast(err.message || 'Không thể tạo tài khoản', 'error') }
    finally { setSaving(false) }
  }

  async function changeAssignment(staffMember: UserItem, eventId: string) {
    setAssigningId(staffMember._id)
    try {
      const ids = eventId ? (staffMember.assignedEvents.includes(eventId) ? staffMember.assignedEvents.filter(id => id !== eventId) : [...staffMember.assignedEvents, eventId]) : []
      await assignEvents(staffMember._id, ids)
      setStaff(list => list.map(item => item._id === staffMember._id ? { ...item, assignedEvents: ids } : item))
      showToast('Đã cập nhật sự kiện được gán')
    } catch (err: any) { showToast(err.message || 'Không thể gán sự kiện', 'error') }
    finally { setAssigningId(null) }
  }

  async function removeStaff(staffMember: UserItem) {
    try {
      await updateUser(staffMember._id, { isActive: !staffMember.isActive })
      setStaff(list => list.map(item => item._id === staffMember._id ? { ...item, isActive: !staffMember.isActive, status: staffMember.isActive ? 'Inactive' : 'Active' } : item))
      showToast(staffMember.isActive ? 'Đã khóa nhân viên soát vé' : 'Đã mở khóa nhân viên soát vé')
    } catch (err: any) { showToast(err.message || 'Không thể remove staff', 'error') }
  }

  async function exportReport(options: ExportOptions, format: string) {
    setShowExport(false)
    try {
      const blob = await downloadAuditReport({ format: format === '.xlsx' ? 'xlsx' : 'pdf', eventId: options.eventId || undefined, result: options.result || undefined, search: search.trim() || undefined, from: options.startDate || undefined, to: options.endDate || undefined })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `security-audit-report-${new Date().toISOString().slice(0, 10)}.${format === '.xlsx' ? 'xlsx' : 'pdf'}`
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url)
      showToast(`Đã tải báo cáo ${format}`)
    } catch (err: any) { showToast(err.message || 'Không thể export báo cáo', 'error') }
  }

  const assignableEvents = events.filter(event =>
    event.reviewStatus === 'approved' &&
    ['published', 'ongoing'].includes(event.status) &&
    +new Date(event.endAt) > Date.now()
  )
  const activeStaffCount = staff.filter(item => item.isActive).length

  return (
    <main className="staff-audit space-y-6 p-4 sm:p-6 xl:p-8">
      <header className="flex flex-col gap-5 border-b border-[#E2DDD0] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#C63D3D]">● VENUE OPERATIONS / ACCESS CONTROL</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#14211D] sm:text-3xl">{superAdmin ? 'Nhật ký bảo mật' : 'Nhân viên & bảo mật'}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#48534E]">{superAdmin ? 'Theo dõi lịch sử soát vé trên toàn hệ thống.' : 'Phân công nhân viên theo sự kiện và theo dõi lịch sử soát vé.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setShowImport(true)} className="min-h-12">Nhập báo cáo</Button>
          <Button variant="secondary" onClick={() => setShowExport(true)} className="min-h-12">Xuất báo cáo</Button>
        </div>
      </header>

      {!superAdmin && (
        <nav aria-label="Quản lý nhân viên và nhật ký" className="flex w-full flex-wrap gap-1 rounded-xl border border-[#E2DDD0] bg-[#ECE8DD] p-1 sm:w-fit">
          {(['staff', 'audit'] as const).map(item => (
            <button key={item} type="button" aria-current={tab === item ? 'page' : undefined}
              onClick={() => setTab(item)}
              className={`min-h-12 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A36] ${tab === item ? 'bg-[#FFFDF7] text-[#14211D] shadow-sm' : 'text-[#48534E] hover:bg-[#FFFDF7]/70'}`}>
              {item === 'staff' ? 'Phân công nhân viên' : 'Nhật ký bảo mật'}
            </button>
          ))}
        </nav>
      )}

      {error && <p role="alert" className="rounded-xl border border-[#C63D3D]/30 bg-[#FCEEEE] p-4 text-sm text-[#C63D3D]">{error}</p>}

      {tab === 'staff' && !superAdmin && (
        <section aria-labelledby="staff-heading" className="overflow-hidden rounded-2xl border border-[#E2DDD0] bg-[#FFFDF7] shadow-sm">
          <div className="flex flex-col gap-4 border-b border-[#E2DDD0] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-[#C63D3D]">GATE TEAM</p>
              <h2 id="staff-heading" className="mt-1 text-lg font-bold text-[#14211D]">Nhân viên soát vé</h2>
              <p className="mt-1 text-xs text-[#48534E]">{activeStaffCount}/{staff.length} đang hoạt động · {assignableEvents.length} sự kiện có thể phân công</p>
            </div>
            <Button variant="primary" onClick={() => setShowInvite(true)} className="min-h-12 self-start sm:self-auto">+ Tạo nhân viên</Button>
          </div>

          {loading ? <p role="status" className="p-8 text-center text-sm text-[#48534E]">Đang tải nhân viên…</p> : staff.length === 0 ? (
            <div className="p-10 text-center"><p className="font-semibold text-[#14211D]">Chưa có nhân viên soát vé</p><p className="mt-1 text-sm text-[#48534E]">Tạo tài khoản để phân công sự kiện.</p></div>
          ) : (
            <div className="grid gap-4 p-4 lg:grid-cols-2 xl:p-5">
              {staff.map(item => {
                const open = assignmentOpen === item._id
                const assignedNames = item.assignedEvents.map(id => events.find(event => event._id === id)?.name).filter(Boolean)
                return <article key={item._id} className="rounded-xl border border-[#E2DDD0] bg-[#F4F1E8] p-4 transition-colors hover:border-[#8E9893] sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#14211D] text-sm font-bold text-[#FFFDF7]">{item.name.slice(0, 2).toUpperCase()}</span>
                      <div className="min-w-0"><h3 className="font-bold text-[#14211D]">{item.name}</h3><p className="break-all text-xs text-[#48534E]">{item.email}</p></div>
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${item.isActive ? 'border-[#16845B]/30 bg-[#EAF6F0] text-[#16845B]' : 'border-[#C63D3D]/30 bg-[#FCEEEE] text-[#C63D3D]'}`}>{item.isActive ? 'Đang hoạt động' : 'Đã khóa'}</span>
                  </div>
                  <div className="mt-4 border-t border-[#E2DDD0] pt-4">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#48534E]">Sự kiện được gán · {item.assignedEvents.length}</p>
                    <div className="mt-2 flex min-h-7 flex-wrap gap-1.5">{assignedNames.length ? assignedNames.map((name, index) => <span key={index} className="max-w-full truncate rounded-md border border-[#E2DDD0] bg-[#FFFDF7] px-2 py-1 text-xs text-[#14211D]" title={name}>{name}</span>) : <span className="text-xs text-[#48534E]">Chưa phân công sự kiện</span>}</div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button type="button" aria-expanded={open} onClick={() => setAssignmentOpen(open ? null : item._id)} className="min-h-12 rounded-lg border border-[#14211D] bg-[#FFFDF7] px-4 text-sm font-semibold text-[#14211D] transition-colors hover:bg-[#ECE8DD] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A36]">{open ? 'Đóng phân công' : 'Chỉnh phân công'}</button>
                    <button type="button" onClick={() => void removeStaff(item)} className="min-h-12 rounded-lg px-3 text-sm font-semibold text-[#C63D3D] hover:bg-[#FCEEEE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C63D3D]">{item.isActive ? 'Khóa tài khoản' : 'Mở khóa'}</button>
                  </div>
                  {open && <div className="mt-4 rounded-xl border border-[#E2DDD0] bg-[#FFFDF7] p-3">
                    <p className="mb-2 text-xs font-semibold text-[#48534E]">Chọn sự kiện cho {item.name}</p>
                    {assignableEvents.length ? <div className="grid gap-1 sm:grid-cols-2">{assignableEvents.map(event => <label key={event._id} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#14211D] hover:bg-[#F4F1E8]"><input type="checkbox" className="size-4 accent-[#16845B]" checked={item.assignedEvents.includes(event._id)} disabled={assigningId === item._id} onChange={() => void changeAssignment(item, event._id)} /><span className="min-w-0 break-words">{event.name}</span></label>)}</div> : <p className="text-xs text-[#48534E]">Chưa có sự kiện đã duyệt và còn mở.</p>}
                    {item.assignedEvents.length > 0 && <button type="button" disabled={assigningId === item._id} onClick={() => void changeAssignment(item, '')} className="mt-2 min-h-12 rounded-lg px-2 text-xs font-semibold text-[#C63D3D] hover:bg-[#FCEEEE] disabled:opacity-50">Gỡ tất cả phân công</button>}
                  </div>}
                </article>
              })}
            </div>
          )}
        </section>
      )}

      {(tab === 'audit' || superAdmin) && (
        <section aria-labelledby="audit-heading" className="overflow-hidden rounded-2xl border border-[#E2DDD0] bg-[#FFFDF7] shadow-sm">
          <div className="flex flex-col gap-4 border-b border-[#E2DDD0] p-5 xl:flex-row xl:items-center xl:justify-between">
            <div><p className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-[#C63D3D]">SECURITY LEDGER</p><h2 id="audit-heading" className="mt-1 text-lg font-bold text-[#14211D]">Nhật ký soát vé</h2><p className="mt-1 text-xs text-[#48534E]">Lưu dấu các lần quét và thao tác liên quan</p></div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative flex-1"><span className="sr-only">Tìm người tham dự hoặc nhân viên</span><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#48534E]"><SearchIcon /></span><input value={search} onChange={event => { setSearch(event.target.value); setAuditPage(1) }} className="min-h-12 w-full rounded-lg border border-[#E2DDD0] bg-[#FFFDF7] pl-9 pr-3 text-sm text-[#14211D] focus-visible:outline-2 focus-visible:outline-[#FF5A36] sm:w-64" placeholder="Tìm người tham dự hoặc nhân viên" /></label>
              <select aria-label="Lọc kết quả quét" value={result} onChange={event => { setResult(event.target.value); setAuditPage(1) }} className="min-h-12 rounded-lg border border-[#E2DDD0] bg-[#FFFDF7] px-3 text-sm text-[#14211D] focus-visible:outline-2 focus-visible:outline-[#FF5A36]"><option value="">Tất cả kết quả</option>{Object.entries(resultLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
            </div>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-[#F4F1E8]"><tr>{['Thời điểm', 'Sự kiện', 'Người tham dự', 'Nhân viên quét', 'Thiết bị', 'Kết quả'].map(h => <th key={h} scope="col" className="border-b border-[#E2DDD0] px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[#48534E]">{h}</th>)}</tr></thead><tbody className="divide-y divide-[#E2DDD0]">{loading && <tr><td colSpan={6} className="p-8 text-center text-[#48534E]">Đang tải nhật ký…</td></tr>}{!loading && visibleAuditLogs.map(row => <tr key={row._id} className="hover:bg-[#F4F1E8]"><td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#48534E]">{new Date(row.createdAt).toLocaleString('vi-VN')}</td><td className="max-w-52 px-4 py-3 font-semibold text-[#14211D]">{row.eventName}</td><td className="px-4 py-3 text-[#48534E]">{row.attendeeName}</td><td className="px-4 py-3 text-[#48534E]">{row.scannedByName || '—'}</td><td className="px-4 py-3 font-mono text-xs text-[#48534E]">{row.deviceId || '—'}</td><td className="px-4 py-3"><span className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-bold ${resultTone(row.result)}`}>{resultLabels[row.result] || row.result}</span></td></tr>)}{!loading && visibleAuditLogs.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-sm text-[#48534E]">Không có bản ghi phù hợp.</td></tr>}</tbody></table></div>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DDD0] bg-[#F4F1E8] px-5 py-3 text-xs text-[#48534E]"><span>Hiển thị {visibleAuditLogs.length}/{auditTotal} bản ghi</span><div className="flex items-center gap-2"><button type="button" disabled={auditPage <= 1} onClick={() => setAuditPage(p => p - 1)} className="min-h-12 rounded-md px-3 font-semibold hover:bg-[#ECE8DD] disabled:opacity-40">Trước</button><span>{auditPage} / {Math.max(1, auditPages)}</span><button type="button" disabled={auditPage >= auditPages} onClick={() => setAuditPage(p => p + 1)} className="min-h-12 rounded-md px-3 font-semibold hover:bg-[#ECE8DD] disabled:opacity-40">Sau</button></div></footer>
        </section>
      )}

      <ExportReportModal open={showExport} events={events} onClose={() => setShowExport(false)} onExport={(format, options) => exportReport(options, format)} />
      <ImportReportModal open={showImport} onClose={() => setShowImport(false)} onImported={message => { showToast(message); setAuditPage(1); setResult('') }} />
      <Modal open={showInvite} onClose={() => setShowInvite(false)} title="Tạo tài khoản nhân viên soát vé"><div className="space-y-4"><Input label="Họ tên" value={inviteName} onChange={setInviteName} /><Input label="Email" type="email" value={inviteEmail} onChange={setInviteEmail} /><Input label="Mật khẩu ban đầu" type="password" value={invitePassword} onChange={setInvitePassword} /><Button variant="primary" disabled={saving} onClick={inviteStaff} className="min-h-12 w-full">{saving ? 'Đang tạo…' : 'Tạo nhân viên'}</Button></div></Modal>
      {toast && <Toast message={toast.message} type={toast.type} />}
    </main>
  )
}
