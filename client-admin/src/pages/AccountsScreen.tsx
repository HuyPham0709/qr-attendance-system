import { FormEvent, useEffect, useState } from 'react'
import { MagnifyingGlass, Plus, ArrowClockwise } from '@phosphor-icons/react'
import { Modal } from '../components/ui/Modal'
import { Button } from '../components/ui/Button'
import { Toast } from '../components/ui/Toast'
import { AuthUser } from '../services/authService'
import { createUser, listUsers, updateUser, UserItem } from '../services/userService'
import { listOrganizations, OrganizationItem } from '../services/organizationService'
import { isSuperAdmin } from '../utils/rbac'

const roleLabels: Record<UserItem['role'], string> = {
  super_admin: 'Quản trị hệ thống', organizer: 'Ban tổ chức', scanner_staff: 'Nhân viên soát vé',
}
const fieldClass = 'min-h-12 w-full rounded-lg border border-[#E2DDD0] bg-[#FFFDF7] px-3 text-sm text-[#14211D] focus-visible:outline-2 focus-visible:outline-[#FF5A36]'
type AccountRole = 'organizer' | 'scanner_staff'

export function AccountsScreen({ user }: { user: AuthUser }) {
  const [accounts, setAccounts] = useState<UserItem[]>([])
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([])
  const [organizationsLoading, setOrganizationsLoading] = useState(true)
  const [organizationsError, setOrganizationsError] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [organizationId, setOrganizationId] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [revision, setRevision] = useState(0)
  const [organizationRevision, setOrganizationRevision] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<UserItem | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newRole, setNewRole] = useState<AccountRole>('scanner_staff')
  const [newOrganizationId, setNewOrganizationId] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toggleTarget, setToggleTarget] = useState<UserItem | null>(null)
  const [toggleError, setToggleError] = useState('')
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!isSuperAdmin(user)) return
    let cancelled = false
    setOrganizationsLoading(true)
    setOrganizationsError('')
    const load = async () => {
      try {
        const first = await listOrganizations({ limit: 100, includeDeleted: true })
        const all = [...first.data]
        // Include every page so account filters and organization names stay complete.
        for (let nextPage = 2; nextPage <= first.pagination.pages && !cancelled; nextPage++) {
          all.push(...(await listOrganizations({ page: nextPage, limit: 100, includeDeleted: true })).data)
        }
        if (!cancelled) setOrganizations(all)
      } catch (err: any) {
        if (!cancelled) setOrganizationsError(err.message || 'Không thể tải danh sách tổ chức')
      } finally { if (!cancelled) setOrganizationsLoading(false) }
    }
    void load()
    return () => { cancelled = true }
  }, [user.id, user.role, organizationRevision])

  useEffect(() => {
    if (!isSuperAdmin(user)) return
    let cancelled = false
    setLoading(true)
    setError('')
    const timer = setTimeout(() => {
      listUsers({ page, limit: 20, includeInactive: true, search: search.trim() || undefined,
        role: role || undefined, organizationId: organizationId || undefined })
        .then(res => {
          if (cancelled) return
          setAccounts(res.data)
          setTotal(res.pagination.total)
          setPages(Math.max(1, res.pagination.pages))
        })
        .catch((err: Error) => { if (!cancelled) setError(err.message || 'Không thể tải tài khoản') })
        .finally(() => { if (!cancelled) setLoading(false) })
    }, search.trim() ? 250 : 0)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [user.id, user.role, page, search, role, organizationId, revision])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  function openForm(account: UserItem | null) {
    setEditing(account)
    setName(account?.name || '')
    setEmail(account?.email || '')
    setPassword('')
    setNewRole('scanner_staff')
    setNewOrganizationId(organizationId || organizations.find(org => org.isActive !== false)?._id || '')
    setFormError('')
    setFormOpen(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      if (editing) await updateUser(editing._id, { name: name.trim(), email: email.trim() })
      else await createUser({ name: name.trim(), email: email.trim(), password,
        role: newRole, organizationId: newOrganizationId })
      setFormOpen(false)
      setPassword('')
      setToast(editing ? 'Đã cập nhật tài khoản' : 'Đã tạo tài khoản')
      if (!editing) { setSearch(''); setRole(''); setOrganizationId(''); setPage(1) }
      setRevision(value => value + 1)
    } catch (err: any) { setFormError(err.message || 'Không thể lưu tài khoản') }
    finally { setSaving(false) }
  }

  async function toggle() {
    if (!toggleTarget) return
    setSaving(true)
    setToggleError('')
    try {
      await updateUser(toggleTarget._id, { isActive: !toggleTarget.isActive })
      setToast(toggleTarget.isActive ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản')
      setToggleTarget(null)
      setRevision(value => value + 1)
    } catch (err: any) { setToggleError(err.message || 'Không thể đổi trạng thái tài khoản') }
    finally { setSaving(false) }
  }

  if (!isSuperAdmin(user)) return null
  const organizationById = new Map(organizations.map(org => [org._id, org]))
  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-bold text-[#14211D]">Tài khoản</h1><p className="mt-1 text-sm text-[#48534E]">{total} tài khoản</p></div>
        <div className="flex gap-2">
          <Button variant="secondary" className="min-h-12" onClick={() => { setRevision(v => v + 1); setOrganizationRevision(v => v + 1) }}><ArrowClockwise size={16} aria-hidden="true" />Tải lại</Button>
          <Button className="min-h-12" disabled={organizationsLoading || !!organizationsError} onClick={() => openForm(null)}><Plus size={16} aria-hidden="true" />Tạo tài khoản</Button>
        </div>
      </header>
      <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_220px_260px]">
        <label className="relative"><span className="sr-only">Tìm theo tên hoặc email</span><MagnifyingGlass size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-4 text-[#48534E]" /><input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Tìm theo tên hoặc email" className={`${fieldClass} pl-10`} /></label>
        <label><span className="sr-only">Lọc vai trò</span><select aria-label="Lọc vai trò" value={role} onChange={e => { setRole(e.target.value); setPage(1) }} className={fieldClass}><option value="">Tất cả vai trò</option>{Object.entries(roleLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label><span className="sr-only">Lọc tổ chức</span><select aria-label="Lọc tổ chức" disabled={organizationsLoading || !!organizationsError} value={organizationId} onChange={e => { setOrganizationId(e.target.value); setPage(1) }} className={fieldClass}><option value="">{organizationsLoading ? 'Đang tải tổ chức…' : 'Tất cả tổ chức'}</option>{organizations.map(org => <option key={org._id} value={org._id}>{org.name}{org.isActive === false ? ' (Lưu trữ)' : ''}</option>)}</select></label>
      </div>
      {organizationsError && <p role="alert" className="rounded-lg bg-[#FCEEEE] p-3 text-sm text-[#B03232]">{organizationsError}</p>}
      {error && <p role="alert" className="rounded-lg bg-[#FCEEEE] p-3 text-sm text-[#B03232]">{error}</p>}
      <section aria-label="Danh sách tài khoản" className="overflow-hidden rounded-xl border border-[#E2DDD0] bg-[#FFFDF7]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-[#F4F1E8] text-[#48534E]"><tr>{['Tài khoản', 'Vai trò', 'Tổ chức', 'Trạng thái', 'Thao tác'].map(title => <th scope="col" key={title} className="px-4 py-3 text-xs font-bold">{title}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#E2DDD0]">
              {loading && <tr><td colSpan={5} className="p-10 text-center text-[#48534E]">Đang tải tài khoản…</td></tr>}
              {!loading && !error && accounts.map(account => {
                const org = organizationById.get(account.organizationId)
                const operationalAccount = account.role !== 'super_admin'
                return <tr key={account._id} className="hover:bg-[#F4F1E8]/40">
                  <td className="px-4 py-3"><p className="font-semibold text-[#14211D]">{account.name || '—'}</p><p className="mt-1 text-xs text-[#48534E]">{account.email}</p></td>
                  <td className="px-4 py-3 text-[#48534E]">{roleLabels[account.role]}</td>
                  <td className="px-4 py-3 text-[#48534E]">{org?.name || (account.organizationId ? 'Không xác định' : '—')}{operationalAccount && org && (org.isActive === false || org.status !== 'active') && <p className="mt-1 w-fit rounded bg-[#FDF4E7] px-2 py-1 text-xs text-[#9A560D]">{org.isActive === false ? 'Tổ chức đã lưu trữ' : org.status === 'locked' ? 'Tổ chức bị khóa' : 'Tổ chức chờ duyệt'}</p>}</td>
                  <td className="px-4 py-3"><span className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${account.isActive ? 'bg-[#EAF6F0] text-[#126B49]' : 'bg-[#FCEEEE] text-[#B03232]'}`}>{account.isActive ? 'Hoạt động' : 'Đã khóa'}</span></td>
                  <td className="px-4 py-3"><div className="flex gap-2"><Button variant="secondary" size="sm" className="min-h-12" onClick={() => openForm(account)}>Sửa</Button>{operationalAccount && <Button variant={account.isActive ? 'danger' : 'secondary'} size="sm" className="min-h-12" disabled={account._id === user.id || saving} onClick={() => { setToggleTarget(account); setToggleError('') }}>{account.isActive ? 'Khóa' : 'Mở khóa'}</Button>}</div></td>
                </tr>
              })}
              {!loading && !error && accounts.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-[#48534E]">Không có tài khoản phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DDD0] bg-[#F4F1E8] px-4 py-3 text-xs text-[#48534E]"><span>{loading ? 'Đang tải…' : `Hiển thị ${error ? 0 : accounts.length}/${total} tài khoản`}</span><div className="flex items-center gap-2"><Button variant="secondary" size="sm" className="min-h-12" disabled={loading || page <= 1} onClick={() => setPage(v => v - 1)}>Trước</Button><span>{page}/{pages}</span><Button variant="secondary" size="sm" className="min-h-12" disabled={loading || page >= pages} onClick={() => setPage(v => v + 1)}>Sau</Button></div></footer>
      </section>
      <Modal open={formOpen} onClose={() => { if (!saving) { setFormOpen(false); setPassword('') } }} title={editing ? 'Sửa tài khoản' : 'Tạo tài khoản'}>
        <form onSubmit={event => void save(event)} className="space-y-4">
          <label className="block text-sm font-semibold text-[#14211D]">Họ tên<input required value={name} onChange={e => setName(e.target.value)} autoComplete="name" className={`${fieldClass} mt-1.5`} /></label>
          <label className="block text-sm font-semibold text-[#14211D]">Email đăng nhập<input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className={`${fieldClass} mt-1.5`} /></label>
          {editing ? <p className="text-sm text-[#48534E]">{roleLabels[editing.role]} · {organizationById.get(editing.organizationId)?.name || '—'}</p> : <>
            <label className="block text-sm font-semibold text-[#14211D]">Vai trò<select aria-label="Vai trò" value={newRole} onChange={e => setNewRole(e.target.value as AccountRole)} className={`${fieldClass} mt-1.5`}><option value="scanner_staff">Nhân viên soát vé</option><option value="organizer">Ban tổ chức</option></select></label>
            <label className="block text-sm font-semibold text-[#14211D]">Tổ chức<select aria-label="Tổ chức" required value={newOrganizationId} onChange={e => setNewOrganizationId(e.target.value)} className={`${fieldClass} mt-1.5`}><option value="">Chọn tổ chức</option>{organizations.filter(org => org.isActive !== false).map(org => <option key={org._id} value={org._id}>{org.name}</option>)}</select></label>
            <label className="block text-sm font-semibold text-[#14211D]">Mật khẩu ban đầu<input required type="password" minLength={6} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" className={`${fieldClass} mt-1.5`} /></label>
          </>}
          {formError && <p role="alert" className="rounded-lg bg-[#FCEEEE] p-3 text-sm text-[#B03232]">{formError}</p>}
          <div className="flex gap-3"><Button variant="secondary" className="min-h-12 flex-1" disabled={saving} onClick={() => { setFormOpen(false); setPassword('') }}>Hủy</Button><Button type="submit" className="min-h-12 flex-1" disabled={saving || !name.trim() || !email.trim() || (!editing && (!newOrganizationId || password.length < 6))}>{saving ? 'Đang lưu…' : 'Lưu tài khoản'}</Button></div>
        </form>
      </Modal>
      <Modal open={!!toggleTarget} onClose={() => { if (!saving) setToggleTarget(null) }} title={toggleTarget?.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}>
        {toggleTarget && <div className="space-y-4"><div><p className="font-semibold text-[#14211D]">{toggleTarget.name}</p><p className="mt-1 text-sm text-[#48534E]">{toggleTarget.email}</p></div>{toggleTarget.isActive && <p className="text-sm text-[#48534E]">Tài khoản sẽ không thể đăng nhập cho đến khi được mở khóa.</p>}{toggleError && <p role="alert" className="rounded-lg bg-[#FCEEEE] p-3 text-sm text-[#B03232]">{toggleError}</p>}<div className="flex gap-3"><Button variant="secondary" className="min-h-12 flex-1" disabled={saving} onClick={() => setToggleTarget(null)}>Hủy</Button><Button variant={toggleTarget.isActive ? 'danger' : 'primary'} className="min-h-12 flex-1" disabled={saving} onClick={() => void toggle()}>{saving ? 'Đang lưu…' : toggleTarget.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}</Button></div></div>}
      </Modal>
      {toast && <Toast message={toast} type="success" />}
    </div>
  )
}
