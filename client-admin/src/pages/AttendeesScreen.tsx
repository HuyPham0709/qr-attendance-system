import React, { useEffect, useState, useMemo, useRef } from 'react'
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  ColumnDef,
} from '@tanstack/react-table'
import { DropdownMenu } from 'radix-ui'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { StatusBadge } from '../components/ui/Badges'
import { Toast } from '../components/ui/Toast'
import { ImportAttendeesModal } from '../components/attendees/ImportAttendeesModal'
import { ManualCheckInModal } from '../components/attendees/ManualCheckInModal'
import { QrInspectModal } from '../components/attendees/QrInspectModal'
import { AuthUser } from '../services/authService'
import {
  AttendeeItem,
  createAttendee,
  deleteAttendee,
  getAttendeeQr,
  listAttendees,
  manualCheckIn,
  resendQrEmail,
  revokeAttendeeQr,
  updateAttendee
} from '../services/attendeeService'
import { EventItem, listEvents } from '../services/eventService'
import { listTicketTypes, TicketTypeItem } from '../services/ticketTypeService'
import { toAttendeeExcelRows } from '../utils/attendeeExcel'
import {
  UsersThree,
  MagnifyingGlass,
  FileArrowDown,
  FileArrowUp,
  Plus,
  DotsThreeVertical,
  QrCode,
  CheckSquare,
  PencilSimple,
  Trash,
  CaretLeft,
  CaretRight,
  Rows,
  ArrowClockwise,
  EnvelopeSimple
} from '@phosphor-icons/react'

interface AttendeesScreenProps {
  user: AuthUser
}

const statusLabel = (status: AttendeeItem['status']) =>
  status === 'checked_in'
    ? 'Checked-in'
    : status === 'cancelled'
    ? 'Revoked'
    : status === 'no_show'
    ? 'No Show'
    : 'Registered'

export function AttendeesScreen({ user }: AttendeesScreenProps) {
  const [attendees, setAttendees] = useState<AttendeeItem[]>([])
  const [events, setEvents] = useState<EventItem[]>([])
  const [eventId, setEventId] = useState('')
  const [ticketTypes, setTicketTypes] = useState<TicketTypeItem[]>([])
  const [ticketTypeId, setTicketTypeId] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [density, setDensity] = useState<'normal' | 'compact'>('normal')

  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null)
  const [target, setTarget] = useState<AttendeeItem | null>(null)
  const [manualTarget, setManualTarget] = useState<AttendeeItem | null>(null)
  const [qrTarget, setQrTarget] = useState<AttendeeItem | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [qrLoading, setQrLoading] = useState(false)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const requestId = useRef(0)

  const notify = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }

  const closeForm = () => {
    setFormMode(null)
    setTarget(null)
    setName('')
    setEmail('')
    setPhone('')
  }

  const openCreate = () => {
    setName('')
    setEmail('')
    setPhone('')
    setTarget(null)
    setTicketTypeId(ticketTypes[0]?._id || '')
    setFormMode('create')
  }

  const openEdit = (item: AttendeeItem) => {
    setName(item.fullName)
    setEmail(item.email)
    setPhone(item.phone || '')
    setTarget(item)
    setFormMode('edit')
  }

  useEffect(() => {
    listEvents({ limit: 100 })
      .then(result => {
        setEvents(result.data)
        if (result.data[0]) setEventId(current => current || result.data[0]._id)
      })
      .catch(err => setError(err.message || 'Không thể nạp danh sách sự kiện'))
  }, [])

  useEffect(() => {
    if (!eventId) { setTicketTypes([]); setTicketTypeId(''); return }
    let cancelled = false
    listTicketTypes(eventId).then(result => {
      if (cancelled) return
      const free = result.data.filter(ticket => ticket.price === 0 && ticket.isActive)
      setTicketTypes(free)
      setTicketTypeId(free[0]?._id || '')
    }).catch(() => { if (!cancelled) { setTicketTypes([]); setTicketTypeId('') } })
    return () => { cancelled = true }
  }, [eventId])

  async function loadAttendees() {
    if (!eventId) return
    const currentRequest = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const result = await listAttendees({
        page,
        limit: 20,
        eventId,
        search: search.trim() || undefined,
        status: status || undefined,
      })
      if (currentRequest !== requestId.current) return
      setAttendees(result.data)
      setPages(result.pagination.pages)
      setTotal(result.pagination.total)
    } catch (err: any) {
      if (currentRequest === requestId.current) setError(err.message || 'Không thể tải danh sách người tham dự')
    } finally {
      if (currentRequest === requestId.current) setLoading(false)
    }
  }

  useEffect(() => {
    loadAttendees()
  }, [eventId, page, search, status])

  async function saveAttendee() {
    if (!name.trim() || !email.trim()) {
      notify('Vui lòng nhập đầy đủ họ tên và email', 'error')
      return
    }
    setSaving(true)
    try {
      if (formMode === 'edit' && target) {
        await updateAttendee(target._id, {
          fullName: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
        })
      } else {
        if (!ticketTypeId) { notify('Sự kiện chưa có loại vé miễn phí', 'error'); return }
        await createAttendee({
          eventId,
          ticketTypeId,
          fullName: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
        })
      }
      notify(formMode === 'edit' ? 'Đã cập nhật thông tin' : 'Đã thêm người tham dự mới')
      closeForm()
      await loadAttendees()
    } catch (err: any) {
      notify(err.message || 'Không thể lưu người tham dự', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function removeAttendee(item: AttendeeItem) {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa người tham dự "${item.fullName}"?`)) return
    try {
      await deleteAttendee(item._id)
      notify('Đã xóa thành công')
      await loadAttendees()
    } catch (err: any) {
      notify(err.message || 'Không thể xóa', 'error')
    }
  }

  async function openQr(item: AttendeeItem) {
    setQrTarget(item)
    setQrDataUrl('')
    setQrLoading(true)
    try {
      setQrDataUrl((await getAttendeeQr(item._id)).dataUrl)
    } catch (err: any) {
      notify(err.message || 'Không thể nạp mã QR', 'error')
    } finally {
      setQrLoading(false)
    }
  }

  async function revoke(item: AttendeeItem) {
    if (!window.confirm(`Thu hồi mã vé QR của ${item.fullName}? Phiên bản mới sẽ được tạo.`)) return
    try {
      const result = await revokeAttendeeQr(item._id)
      notify(`Đã thu hồi QR. Phiên bản mới: v${result.qrVersion}`)
      setQrTarget(null)
      await loadAttendees()
    } catch (err: any) {
      notify(err.message || 'Không thể thu hồi QR', 'error')
    }
  }

  async function resend(item: AttendeeItem) {
    try {
      const result = await resendQrEmail(item._id, item.ticketCode || item._id)
      notify(result.emailSent ? 'Đã gửi lại email vé QR thành công' : 'SMTP chưa cấu hình; email chưa được gửi')
    } catch (err: any) {
      notify(err.message || 'Không thể gửi lại email', 'error')
    }
  }

  async function confirmManual(reason: string) {
    if (!manualTarget) return
    try {
      await manualCheckIn({ attendeeId: manualTarget._id, reason })
      setManualTarget(null)
      notify('Đã ghi nhận điểm danh thủ công')
      await loadAttendees()
    } catch (err: any) {
      notify(err.message || 'Không thể điểm danh', 'error')
    }
  }

  async function exportExcel() {
    if (!eventId || !total) {
      notify('Không có dữ liệu để xuất', 'error')
      return
    }
    try {
    const all: AttendeeItem[] = []
    for (let exportPage = 1; exportPage <= Math.ceil(total / 100); exportPage++) {
      const result = await listAttendees({ page: exportPage, limit: 100, eventId, search: search.trim() || undefined, status: status || undefined })
      all.push(...result.data)
    }
    const XLSX = await import('xlsx')
    const sheet = XLSX.utils.json_to_sheet(toAttendeeExcelRows(all))
    const book = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(book, sheet, 'Danh sách người tham dự')
    XLSX.writeFile(book, `danh-sach-ve-${new Date().toISOString().slice(0, 10)}.xlsx`)
    notify(`Đã xuất ${all.length} người tham dự theo bộ lọc hiện tại`)
    } catch (err: any) {
      notify(err.message || 'Không thể xuất Excel', 'error')
    }
  }

  // TanStack Table Column Definitions
  const columns = useMemo<ColumnDef<AttendeeItem>[]>(
    () => [
      {
        header: 'Người Tham Dự',
        accessorKey: 'fullName',
        cell: info => (
          <div>
            <div className="font-bold text-[#14211D]">{info.getValue() as string}</div>
            <div className="text-xs text-[#8E9893] font-mono">{info.row.original.email}</div>
          </div>
        ),
      },
      {
        header: 'Trạng Thái',
        accessorKey: 'status',
        cell: info => <StatusBadge status={statusLabel(info.getValue() as any) as any} />,
      },
      {
        header: 'Phiên Bản QR',
        accessorKey: 'qrVersion',
        cell: info => (
          <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F4F1E8] border border-[#E2DDD0] font-bold">
            v{info.getValue() as number}
          </span>
        ),
      },
      {
        header: 'Thời Gian Điểm Danh',
        accessorKey: 'checkIn.checkInAt',
        cell: info => {
          const val = info.row.original.checkIn?.checkInAt
          return (
            <span className="text-xs text-[#48534E] font-mono">
              {val ? new Date(val).toLocaleString('vi-VN') : '—'}
            </span>
          )
        },
      },
      {
        header: 'Cổng',
        accessorKey: 'checkIn.gate',
        cell: info => (
          <span className="text-xs font-mono font-bold text-[#14211D]">
            {info.row.original.checkIn?.gate || '—'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Thao Tác',
        cell: ({ row }) => {
          const item = row.original
          return (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  aria-label="Tùy chọn thao tác"
                  className="p-1.5 rounded-lg border border-[#E2DDD0] bg-[#FFFDF7] hover:bg-[#F4F1E8] text-[#48534E] hover:text-[#14211D] transition-colors cursor-pointer"
                >
                  <DotsThreeVertical size={16} weight="bold" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  className="z-50 min-w-[180px] bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl p-1 shadow-lg text-xs"
                >
                  <DropdownMenu.Item
                    onClick={() => openQr(item)}
                    className="flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#F4F1E8] text-[#14211D] font-medium cursor-pointer outline-none"
                  >
                    <QrCode size={16} className="text-[#FF5A36]" />
                    Xem mã vé QR
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onClick={() => setManualTarget(item)}
                    className="flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#F4F1E8] text-[#14211D] font-medium cursor-pointer outline-none"
                  >
                    <CheckSquare size={16} className="text-[#16845B]" />
                    Điểm danh thủ công
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onClick={() => openEdit(item)}
                    className="flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#F4F1E8] text-[#14211D] font-medium cursor-pointer outline-none"
                  >
                    <PencilSimple size={16} />
                    Sửa thông tin
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="h-px bg-[#E2DDD0] my-1" />
                  <DropdownMenu.Item
                    onClick={() => removeAttendee(item)}
                    className="flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#FCEEEE] text-[#C63D3D] font-medium cursor-pointer outline-none"
                  >
                    <Trash size={16} />
                    Xóa người tham dự
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )
        },
      },
    ],
    [page]
  )

  const table = useReactTable({
    data: attendees,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const statusChips = [
    { id: '', label: 'Tất cả' },
    { id: 'registered', label: 'Đã đăng ký' },
    { id: 'checked_in', label: 'Đã điểm danh' },
    { id: 'cancelled', label: 'Đã thu hồi' },
    { id: 'no_show', label: 'Vắng mặt' },
  ]

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E2DDD0]">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#FF5A36] uppercase tracking-wider mb-1">
            <UsersThree size={16} weight="bold" />
            ATTENDEE ENGINE
          </div>
          <h1 className="text-2xl font-black text-[#14211D] tracking-tight">Quản Lý Người Tham Dự</h1>
          <p className="text-xs text-[#8E9893] mt-0.5">
            Tổng số: <span className="font-bold text-[#14211D]">{total}</span> người tham dự{' '}
            {user.organizationName ? `· ${user.organizationName}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={eventId}
            onChange={e => {
              setEventId(e.target.value)
              setPage(1)
            }}
            className="px-3 py-2 text-xs font-semibold border border-[#E2DDD0] rounded-lg bg-[#FFFDF7] text-[#14211D] outline-none focus:border-[#FF5A36]"
          >
            {events.map(ev => (
              <option key={ev._id} value={ev._id}>
                {ev.name}
              </option>
            ))}
          </select>

          <Button variant="secondary" size="sm" onClick={exportExcel} className="font-semibold">
            <FileArrowDown size={15} weight="bold" />
            Xuất Excel
          </Button>

          <Button
            variant="secondary"
            size="sm"
            disabled={!eventId}
            onClick={() => setShowImport(true)}
            className="font-semibold"
          >
            <FileArrowUp size={15} weight="bold" />
            Nhập Excel
          </Button>

          <Button
            variant="primary"
            size="sm"
            disabled={!eventId}
            onClick={openCreate}
            className="font-bold"
          >
            <Plus size={15} weight="bold" />
            Thêm Người Tham Dự
          </Button>
        </div>
      </div>

      {/* Filter & Search Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FFFDF7] p-3 rounded-xl border border-[#E2DDD0]">
        <div className="relative flex-1 max-w-md">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E9893]">
            <MagnifyingGlass size={16} />
          </span>
          <input
            type="text"
            placeholder="Tìm theo họ tên hoặc email…"
            value={search}
            onChange={e => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E2DDD0] bg-[#F4F1E8] text-[#14211D] placeholder:text-[#8E9893] focus:bg-[#FFFDF7] focus:border-[#FF5A36] outline-none"
          />
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {statusChips.map(chip => {
            const active = status === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setStatus(chip.id)
                  setPage(1)
                }}
                className={`px-2.5 py-1 text-xs rounded-md font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#14211D] text-[#FFFDF7]'
                    : 'bg-[#F4F1E8] text-[#48534E] hover:bg-[#ECE8DD] border border-[#E2DDD0]'
                }`}
              >
                {chip.label}
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setDensity(d => (d === 'normal' ? 'compact' : 'normal'))}
            title="Đổi mật độ hiển thị bảng"
            className="p-2 rounded-md border border-[#E2DDD0] bg-[#F4F1E8] hover:bg-[#ECE8DD] text-[#48534E] transition-colors cursor-pointer ml-1"
          >
            <Rows size={16} weight={density === 'compact' ? 'fill' : 'regular'} />
          </button>

          <button
            type="button"
            onClick={() => loadAttendees()}
            title="Tải lại dữ liệu"
            className="p-2 rounded-md border border-[#E2DDD0] bg-[#F4F1E8] hover:bg-[#ECE8DD] text-[#48534E] transition-colors cursor-pointer"
          >
            <ArrowClockwise size={16} />
          </button>
        </div>
      </div>

      {/* TanStack Table Desktop Display */}
      <div className="hidden md:block bg-[#FFFDF7] rounded-xl border border-[#E2DDD0] shadow-xs overflow-hidden">
        {loading && (
          <div className="p-12 text-center text-xs text-[#8E9893] font-mono">
            Đang nạp dữ liệu người tham dự...
          </div>
        )}
        {error && (
          <div className="p-12 text-center text-xs text-[#C63D3D] font-mono">{error}</div>
        )}
        {!loading && !error && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                {table.getHeaderGroups().map(headerGroup => (
                  <tr key={headerGroup.id} className="bg-[#F4F1E8] border-b border-[#E2DDD0]">
                    {headerGroup.headers.map(header => (
                      <th
                        key={header.id}
                        className="px-4 py-3 font-mono font-bold uppercase tracking-wider text-[#48534E] text-[11px]"
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-[#E2DDD0]">
                {table.getRowModel().rows.map(row => (
                  <tr
                    key={row.id}
                    className="hover:bg-[#F4F1E8]/50 transition-colors"
                  >
                    {row.getVisibleCells().map(cell => (
                      <td
                        key={cell.id}
                        className={`px-4 ${
                          density === 'compact' ? 'py-2' : 'py-3.5'
                        }`}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
                {attendees.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-xs text-[#8E9893] font-mono">
                      Chưa tìm thấy người tham dự nào phù hợp với bộ lọc.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mobile Card List View (zero horizontal overflow) */}
      <div className="md:hidden space-y-3">
        {loading && (
          <div className="p-6 text-center text-xs text-[#8E9893] font-mono">Đang nạp dữ liệu...</div>
        )}
        {!loading &&
          attendees.map(item => (
            <div
              key={item._id}
              className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl p-4 space-y-2 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-bold text-sm text-[#14211D]">{item.fullName}</div>
                  <div className="text-xs text-[#8E9893] font-mono">{item.email}</div>
                </div>
                <StatusBadge status={statusLabel(item.status) as any} />
              </div>

              <div className="flex items-center justify-between text-xs text-[#48534E] pt-2 border-t border-[#E2DDD0] font-mono">
                <span>Cổng: <strong>{item.checkIn?.gate || '—'}</strong></span>
                <span>QR: <strong>v{item.qrVersion}</strong></span>
              </div>

              <div className="flex gap-1.5 pt-2">
                <Button variant="secondary" size="sm" onClick={() => openQr(item)} className="flex-1">
                  Mã QR
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setManualTarget(item)} className="flex-1">
                  Điểm danh
                </Button>
                <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                  Sửa
                </Button>
              </div>
            </div>
          ))}
      </div>

      {/* Pagination Footer */}
      <div className="flex items-center justify-between text-xs text-[#8E9893] font-mono pt-2">
        <span>
          Hiển thị {attendees.length} trên tổng số {total} bản ghi
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage(v => v - 1)}
          >
            <CaretLeft size={14} weight="bold" /> Trước
          </Button>
          <span className="font-bold text-[#14211D]">
            {page} / {pages || 1}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= pages}
            onClick={() => setPage(v => v + 1)}
          >
            Sau <CaretRight size={14} weight="bold" />
          </Button>
        </div>
      </div>

      {/* Modals */}
      <ImportAttendeesModal
        open={showImport}
        eventId={eventId}
        onClose={() => setShowImport(false)}
        onImportComplete={async msg => {
          notify(msg)
          await loadAttendees()
        }}
      />

      <ManualCheckInModal
        open={!!manualTarget}
        onClose={() => setManualTarget(null)}
        onConfirm={confirmManual}
      />

      <QrInspectModal
        attendee={
          qrTarget
            ? {
                ...qrTarget,
                name: qrTarget.fullName,
                status: statusLabel(qrTarget.status),
                ticket: 'Khán giả',
              }
            : null
        }
        qrDataUrl={qrDataUrl}
        qrLoading={qrLoading}
        onClose={() => setQrTarget(null)}
        onResendEmail={() => qrTarget && resend(qrTarget)}
        onRevoke={() => qrTarget && revoke(qrTarget)}
      />

      <Modal
        open={!!formMode}
        onClose={closeForm}
        title={formMode === 'edit' ? 'Chỉnh Sửa Người Tham Dự' : 'Thêm Người Tham Dự Mới'}
      >
        <div className="space-y-4">
          <Input label="Họ và tên" value={name} onChange={setName} placeholder="Nguyễn Văn A" />
          <Input label="Địa chỉ Email" type="email" value={email} onChange={setEmail} placeholder="nguyenvana@gmail.com" />
          <Input label="Số điện thoại" value={phone} onChange={setPhone} placeholder="0912345678" />
          {formMode === 'create' && <label className="block text-sm font-semibold text-[#48534E]">Loại vé miễn phí
            <select value={ticketTypeId} onChange={event => setTicketTypeId(event.target.value)} className="mt-2 w-full rounded-lg border border-[#E2DDD0] bg-[#FFFDF7] px-3 py-2 text-[#14211D]" required>
              {ticketTypes.length ? ticketTypes.map(ticket => <option key={ticket._id} value={ticket._id}>{ticket.name}{ticket.quantityLimit != null ? ` · còn ${Math.max(0, ticket.quantityLimit - ticket.quantitySold)}` : ''}</option>) : <option value="">Chưa có vé miễn phí</option>}
            </select>
          </label>}
          <div className="flex gap-2 pt-2">
            <Button variant="secondary" onClick={closeForm} className="flex-1">
              Hủy
            </Button>
            <Button variant="primary" disabled={saving} onClick={saveAttendee} className="flex-1 font-bold">
              {saving ? 'Đang lưu...' : 'Lưu Thông Tin'}
            </Button>
          </div>
        </div>
      </Modal>

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  )
}
