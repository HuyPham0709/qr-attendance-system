import { useEffect, useState } from 'react'
import { Modal } from './ui/Modal'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { OrganizationItem } from '../services/organizationService'
import { createUser, listUsers, updateUser, UserItem } from '../services/userService'

export function OrganizerAccountsModal({ organization, onClose }: { organization: OrganizationItem | null; onClose: () => void }) {
  const [accounts, setAccounts] = useState<UserItem[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  async function refresh() {
    if (!organization) return
    const res = await listUsers({ role: 'organizer', organizationId: organization._id, includeInactive: true, page, limit: 10 })
    setAccounts(res.data); setPages(Math.max(1, res.pagination.pages))
  }
  useEffect(() => { setPage(1); setName(''); setEmail(''); setPassword(''); setMessage(''); setError('') }, [organization?._id])
  useEffect(() => { if (organization) void refresh().catch(err => setError(err.message)) }, [organization?._id, page])
  async function create() {
    if (!organization) return
    setBusy(true); setError(''); setMessage('')
    try {
      await createUser({ name: name.trim(), email: email.trim(), password, role: 'organizer', organizationId: organization._id })
      setName(''); setEmail(''); setPassword(''); setMessage('Đã tạo tài khoản.'); await refresh()
    } catch (err: any) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function toggle(account: UserItem) {
    setBusy(true); setError('')
    try { await updateUser(account._id, { isActive: !account.isActive }); await refresh() }
    catch (err: any) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <Modal open={!!organization} onClose={() => { if (!busy) onClose() }} title={'Tài khoản Ban tổ chức · ' + (organization?.name || '')}>
    <div className="space-y-4">
      {accounts.map(account => <div key={account._id} className="flex flex-wrap justify-between items-center gap-2 border border-[#E2DDD0] rounded-lg p-3"><div className="text-sm"><strong>{account.name}</strong><p>{account.email}</p><p>{account.isActive ? 'Hoạt động' : 'Đã khóa'}</p></div><Button variant="secondary" disabled={busy} onClick={() => void toggle(account)}>{account.isActive ? 'Khóa tài khoản' : 'Mở khóa'}</Button></div>)}
      <div className="flex justify-between items-center"><Button variant="secondary" disabled={page <= 1 || busy} onClick={() => setPage(p => p - 1)}>Trước</Button><span>{page}/{pages}</span><Button variant="secondary" disabled={page >= pages || busy} onClick={() => setPage(p => p + 1)}>Sau</Button></div>
      {organization?.isActive !== false && <div className="border-t border-[#E2DDD0] pt-4 space-y-3"><h3 className="font-bold">Tạo tài khoản Ban tổ chức</h3><Input label="Họ tên người phụ trách" value={name} onChange={setName} /><Input label="Email đăng nhập" type="email" value={email} onChange={setEmail} /><Input label="Mật khẩu ban đầu" type="password" value={password} onChange={setPassword} /><Button disabled={busy || !name.trim() || !email.trim() || password.length < 6} onClick={() => void create()}>Tạo tài khoản</Button></div>}
      {error && <p role="alert" className="text-[#C63D3D]">{error}</p>}{message && <p role="status" className="text-sm">{message}</p>}
    </div>
  </Modal>
}
