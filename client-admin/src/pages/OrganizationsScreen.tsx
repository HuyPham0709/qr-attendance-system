import React, { useEffect, useState } from 'react'
import { Toast } from '../components/ui/Toast'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { OrganizerAccountsModal } from '../components/OrganizerAccountsModal'
import { createOrganization, deleteOrganization, listOrganizations, OrganizationItem, updateOrganization } from '../services/organizationService'

// Mục 1.1 spec — chức năng của Super Admin: "Quản lý tài khoản Organizer
// (duyệt/khóa tổ chức)". Đây là màn hình duy nhất chỉ Super Admin có
// quyền vào (xem rbac.ts). Nó KHÔNG hiện dữ liệu attendee (tên/email/SĐT
// người tham dự) của bất kỳ tổ chức nào — đúng nguyên tắc least privilege
// nêu ở mục 1.1: chỉ hiện thông tin cấp tổ chức (tên org, plan, số sự
// kiện, email chủ sở hữu) cần thiết để duyệt/khóa, không đào sâu vào dữ
// liệu vận hành sự kiện của Organizer.
type Status = 'active' | 'pending' | 'locked' | 'deleted'
const STATUS_STYLE: Record<Status, { bg: string; text: string; dot: string }> = {
  active: { bg: 'bg-emerald-50 border border-emerald-200', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  pending: { bg: 'bg-amber-50 border border-amber-200', text: 'text-amber-700', dot: 'bg-amber-500' },
  locked: { bg: 'bg-red-50 border border-red-200', text: 'text-red-700', dot: 'bg-red-500' },
  deleted: { bg: 'bg-slate-100 border border-slate-300', text: 'text-slate-600', dot: 'bg-slate-500' },
}

export function OrganizationsScreen() {
  const [orgs, setOrgs] = useState<OrganizationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<OrganizationItem | null>(null)
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [createStatus, setCreateStatus] = useState<'pending' | 'active'>('pending')
  const [accountOrg, setAccountOrg] = useState<OrganizationItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)

  function showToast(msg: string, type: 'success' | 'error' = 'success') {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  function statusOf(org: OrganizationItem): Status {
    if (org.status === 'locked') return 'locked'
    if (org.isActive === false) return 'deleted'
    if (org.status) return org.status
    return 'active'
  }

  function loadOrganizations() {
    setLoading(true)
    setError('')
    listOrganizations({ page, limit: 10, search: search.trim() || undefined, includeDeleted: true })
      .then(res => { setOrgs(res.data); setPages(res.pagination.pages); setTotal(res.pagination.total) })
      .catch(err => setError(err.message || 'Không thể tải danh sách tổ chức'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadOrganizations() }, [page, search])

  function openCreate() {
    setEditing(null); setName(''); setSlug(''); setOwnerEmail(''); setCreateStatus('pending'); setShowForm(true)
  }

  function openEdit(org: OrganizationItem) {
    setEditing(org); setName(org.name); setSlug(org.slug); setOwnerEmail(org.ownerEmail || ''); setShowForm(true)
  }

  async function saveOrganization() {
    if (!name.trim() || (!editing && !slug.trim())) return
    setSaving(true)
    try {
      if (editing) await updateOrganization(editing._id, { name: name.trim(), ownerEmail: ownerEmail.trim() })
      else await createOrganization({ name: name.trim(), slug: slug.trim(), status: createStatus, ...(ownerEmail.trim() ? { ownerEmail: ownerEmail.trim() } : {}) })
      setShowForm(false); showToast(editing ? 'Đã cập nhật tổ chức' : 'Đã tạo tổ chức'); loadOrganizations()
    } catch (err: any) { showToast(err.message || 'Không thể lưu tổ chức', 'error') }
    finally { setSaving(false) }
  }

  async function toggleOrganization(org: OrganizationItem) {
    const nextStatus: Status = ['locked', 'pending'].includes(statusOf(org)) ? 'active' : 'locked'
    setBusyId(org._id)
    try {
      await updateOrganization(org._id, { status: nextStatus, isActive: true })
      showToast(nextStatus === 'locked' ? 'Đã khóa tổ chức' : 'Đã mở khóa tổ chức')
      loadOrganizations()
    } catch (err: any) { showToast(err.message || 'Không thể cập nhật trạng thái', 'error') }
    finally { setBusyId(null) }
  }

  async function restoreOrganization(org: OrganizationItem) {
    setBusyId(org._id)
    try {
      await updateOrganization(org._id, { isActive: true, status: 'active' })
      showToast('Đã khôi phục tổ chức')
      loadOrganizations()
    } catch (err: any) { showToast(err.message || 'Không thể khôi phục tổ chức', 'error') }
    finally { setBusyId(null) }
  }

  async function removeOrganization(org: OrganizationItem) {
    if (!window.confirm(`Lưu trữ tổ chức "${org.name}"? Tài khoản và sự kiện của tổ chức sẽ ngừng hoạt động; dữ liệu được giữ lại.`)) return
    setBusyId(org._id)
    try { await deleteOrganization(org._id); showToast('Đã lưu trữ tổ chức'); loadOrganizations() }
    catch (err: any) { showToast(err.message || 'Không thể lưu trữ tổ chức', 'error') }
    finally { setBusyId(null) }
  }

  const activeCount = orgs.filter(o => statusOf(o) === 'active').length
  const pendingCount = orgs.filter(o => statusOf(o) === 'pending').length
  const deletedCount = orgs.filter(o => statusOf(o) === 'deleted').length

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Tổ chức</h1>
          <p className="text-sm text-slate-500">
            {total} tổ chức trên hệ thống · Trang này: {activeCount} hoạt động · {pendingCount} chờ duyệt · {deletedCount} lưu trữ
          </p>
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="w-72"><Input label="Tìm theo tên" placeholder="Tên tổ chức..." value={search} onChange={v => { setSearch(v); setPage(1) }} /></div>
        <Button variant="primary" onClick={openCreate}>+ Tạo tổ chức</Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              {['Tổ chức', 'Sự kiện', 'Ngày tạo', 'Trạng thái', 'Thao tác'].map(h => (
                <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!loading && !error && orgs.map(o => {
              const status = statusOf(o)
              return <tr key={o._id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60 transition-colors">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-linear-to-br from-slate-600 to-slate-800 flex items-center justify-center text-white text-xs font-bold shrink-0">
                      {o.name.slice(0, 2).toUpperCase()}
                    </div>
                    <span className="font-semibold text-slate-800">{o.name}</span>
                  </div>
                </td>
                <td className="px-5 py-4">
                  <span title="Số sự kiện của tổ chức" className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">{o.eventsCount}</span>
                </td>
                <td className="px-5 py-4 text-xs text-slate-500 font-mono">{new Date(o.createdAt).toLocaleDateString('vi-VN')}</td>
                <td className="px-5 py-4">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[status].bg} ${STATUS_STYLE[status].text}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${STATUS_STYLE[status].dot}`} />
                    {status === 'active' ? 'Hoạt động' : status === 'pending' ? 'Chờ duyệt' : status === 'locked' ? 'Đã khóa' : 'Đã lưu trữ'}
                  </span>
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-1">
                    <Button variant="secondary" size="sm" onClick={() => setAccountOrg(o)}>Tài khoản nhà tổ chức</Button>
                    {status === 'deleted' ? <button disabled={busyId === o._id} onClick={() => restoreOrganization(o)} className="px-2.5 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors font-medium">Khôi phục</button> : <><button disabled={busyId === o._id} onClick={() => openEdit(o)} className="px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition-colors font-medium">Sửa</button><button disabled={busyId === o._id} onClick={() => toggleOrganization(o)} className="px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded-lg transition-colors font-medium">{status === 'pending' ? 'Duyệt tổ chức' : status === 'locked' ? 'Mở khóa' : 'Khóa'}</button><button disabled={busyId === o._id} onClick={() => removeOrganization(o)} className="px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded-lg transition-colors font-medium">Lưu trữ</button></>}
                  </div>
                </td>
              </tr>
            })}
            {loading && <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">Đang tải...</td></tr>}
            {error && <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-red-500">{error}</td></tr>}
            {!loading && !error && orgs.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">Không tìm thấy tổ chức.</td></tr>}
          </tbody>
        </table>
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-50 bg-slate-50/50 text-xs text-slate-400">
          <span>Số sự kiện lấy từ dữ liệu thực của tổ chức.</span>
          <div className="flex items-center gap-2"><button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Trước</button><span>{page} / {pages}</span><button disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Sau</button></div>
        </div>
      </div>

      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Chỉnh sửa tổ chức' : 'Tạo tổ chức'}>
        <div className="space-y-4">
          <Input label="Tên tổ chức" value={name} onChange={setName} />
          {!editing && <Input label="Slug" value={slug} onChange={setSlug} placeholder="my-organization" />}
          <Input label="Email liên hệ tổ chức (tùy chọn)" type="email" value={ownerEmail} onChange={setOwnerEmail} />
          {!editing && <label className="block text-sm">Trạng thái<select aria-label="Trạng thái tổ chức mới" value={createStatus} onChange={e => setCreateStatus(e.target.value as 'active' | 'pending')} className="w-full min-h-12 border rounded-lg mt-2 px-3"><option value="pending">Chờ duyệt</option><option value="active">Đã duyệt, hoạt động</option></select></label>}
          <div className="flex gap-2"><Button variant="secondary" onClick={() => setShowForm(false)} className="flex-1">Hủy</Button><Button variant="primary" disabled={saving} onClick={saveOrganization} className="flex-1">{saving ? 'Đang lưu...' : 'Lưu'}</Button></div>
        </div>
      </Modal>

      {toast && <Toast message={toast.msg} type={toast.type} />}
      <OrganizerAccountsModal organization={accountOrg} onClose={() => setAccountOrg(null)} />
    </div>
  )
}
