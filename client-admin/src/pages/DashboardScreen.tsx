import React, { useState, useEffect, useRef } from 'react'
import { ScanOutcomeBadge, EventStatusBadge } from '../components/ui/Badges'
import { AuthUser } from '../services/authService'
import { isSuperAdmin } from '../utils/rbac'
import { DashboardActivity, DashboardStats, getOrganizerStats, getSystemStats } from '../services/dashboardService'
import { scanResultTone } from '../utils/scanResults'
import { listEvents } from '../services/eventService'
import { CheckinUpdate, joinEvent } from '../services/socketService'
import {
  Gauge,
  UsersThree,
  CheckCircle,
  Clock,
  WarningCircle,
  Broadcast,
  Buildings,
  CalendarBlank,
  ShieldCheck,
  TrendUp,
  MapPin
} from '@phosphor-icons/react'

interface DashboardScreenProps {
  user: AuthUser
}

export function DashboardScreen({ user }: DashboardScreenProps) {
  const [stats, setStats] = useState<any>(null)
  const [events, setEvents] = useState<any[]>([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')

    const fetchData = async () => {
      try {
        const eventsRes = await listEvents({ limit: 100 })
        const availableEvents = (eventsRes.data || []).filter(event => event.status !== 'cancelled')
        const firstEventId = (availableEvents.find(event => +new Date(event.endAt) > Date.now()) || availableEvents[0])?._id || ''
        const data = isSuperAdmin(user) ? await getSystemStats() : firstEventId ? await getOrganizerStats(firstEventId) : null
        if (!cancelled) {
          setStats(data)
          setEvents(isSuperAdmin(user) ? eventsRes.data || [] : availableEvents)
          setSelectedEventId(firstEventId)
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Không thể tải dữ liệu điều hành')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchData()
    return () => { cancelled = true }
  }, [user])

  useEffect(() => {
    if (isSuperAdmin(user) || !selectedEventId) return
    let cancelled = false
    setLoading(true)
    getOrganizerStats(selectedEventId)
      .then(data => { if (!cancelled) { setStats(data); setError('') } })
      .catch((err: Error) => { if (!cancelled) setError(err.message || 'Không thể tải dữ liệu sự kiện') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [selectedEventId, user])

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="text-xs text-[#8E9893] font-mono flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#FF5A36] animate-ping" />
          Đang kết nối trung tâm điều hành...
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="text-xs text-[#C63D3D] font-mono bg-[#FCEEEE] p-4 rounded-xl border border-[#C63D3D]/30 max-w-md text-center">
          {error}
        </div>
      </div>
    )
  }

  if (!stats && events.length === 0 && !isSuperAdmin(user)) return <div className="p-8 text-sm">Chưa có sự kiện để điều phối.</div>
  if (!stats) return null

  if (isSuperAdmin(user)) {
    return <SystemOverviewDashboard stats={stats} events={events} />
  }
  return <OrganizerDashboard user={user} stats={stats} events={events} selectedEventId={selectedEventId} onSelectEvent={setSelectedEventId} />
}

function SystemOverviewDashboard({ stats, events }: { stats: any; events: any[] }) {
  const activeOrgs = stats.activeOrgs || 0
  const pendingOrgs = stats.pendingOrgs || 0
  const lockedOrgs = stats.lockedOrgs || 0

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E2DDD0]">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#FF5A36] uppercase tracking-wider mb-1">
            <Gauge size={16} weight="bold" />
            BÀN GIÁM SÁT HỆ THỐNG
          </div>
          <h1 className="text-2xl font-black text-[#14211D] tracking-tight">Tổng Quan Nền Tảng</h1>
          <p className="text-xs text-[#8E9893] mt-0.5">
            Giám sát vận hành toàn bộ tổ chức và sự kiện · Phân quyền Super Admin
          </p>
        </div>
      </div>

      {/* Operations Status Strip */}
      <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2DDD0]">
          <div className="p-5">
            <div className="flex items-center justify-between text-[#8E9893] mb-2">
              <span className="text-xs font-mono uppercase">Tổ chức đối tác</span>
              <Buildings size={18} className="text-[#14211D]" />
            </div>
            <div className="text-3xl font-black text-[#14211D] font-mono">{stats.totalOrgs || 0}</div>
            <div className="text-xs text-[#16845B] font-medium mt-1">
              ● {activeOrgs} tổ chức đang hoạt động
            </div>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between text-[#8E9893] mb-2">
              <span className="text-xs font-mono uppercase">Tổng số sự kiện</span>
              <CalendarBlank size={18} className="text-[#FF5A36]" />
            </div>
            <div className="text-3xl font-black text-[#14211D] font-mono">{stats.totalEvents || 0}</div>
            <div className="text-xs text-[#48534E] mt-1">Trên toàn bộ nền tảng</div>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between text-[#8E9893] mb-2">
              <span className="text-xs font-mono uppercase">Sự kiện chờ duyệt</span>
              <Clock size={18} className="text-[#C97812]" />
            </div>
            <div className="text-3xl font-black text-[#C97812] font-mono">{stats.pendingEvents || 0}</div>
            <div className="text-xs text-[#48534E] mt-1">{pendingOrgs} tổ chức chờ duyệt</div>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between text-[#8E9893] mb-2">
              <span className="text-xs font-mono uppercase">Tạm khóa bảo mật</span>
              <ShieldCheck size={18} className="text-[#C63D3D]" />
            </div>
            <div className="text-3xl font-black text-[#C63D3D] font-mono">{lockedOrgs}</div>
            <div className="text-xs text-[#48534E] mt-1">Vi phạm chính sách soát vé</div>
          </div>
        </div>
      </div>

      {/* Events Table */}
      <div className="bg-[#FFFDF7] rounded-xl border border-[#E2DDD0] shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2DDD0] bg-[#F4F1E8] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#14211D] uppercase font-mono tracking-wide">
            Danh Sách Sự Kiện ({events.length})
          </h3>
        </div>

        {events.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#8E9893] font-mono">Chưa có sự kiện nào.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2DDD0] bg-[#FFFDF7] text-[#8E9893] font-mono uppercase text-[11px]">
                  <th className="px-4 py-3">Tên sự kiện</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Địa điểm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD0]">
                {events.map((e: any) => {
                  const start = e.startAt ? new Date(e.startAt).toLocaleString('vi-VN') : '—'
                  const end = e.endAt ? new Date(e.endAt).toLocaleString('vi-VN') : '—'
                  return (
                    <tr key={e._id} className="hover:bg-[#F4F1E8]/50 transition-colors">
                      <td className="px-4 py-3.5 font-bold text-[#14211D]">{e.name}</td>
                      <td className="px-4 py-3.5">
                        <EventStatusBadge status={(['published', 'ongoing'].includes(e.status) && +new Date(e.endAt) <= Date.now() ? 'completed' : e.status === 'published' && +new Date(e.startAt) <= Date.now() ? 'ongoing' : e.status) as any} />
                        <div className="mt-1 text-[#48534E]">{e.reviewStatus === 'pending' ? 'Chờ Admin duyệt' : e.reviewStatus === 'approved' ? 'Đã duyệt' : e.reviewStatus === 'rejected' ? 'Cần sửa hồ sơ' : 'Chưa gửi duyệt'}</div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#48534E]">
                        <div>{start}</div>
                        <div className="text-[#8E9893] text-[11px]">{end}</div>
                      </td>
                      <td className="px-4 py-3.5 text-[#48534E] max-w-xs truncate">
                        {e.location?.address || '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function OrganizerDashboard({ user, stats, events, selectedEventId, onSelectEvent }: { user: AuthUser; stats: DashboardStats; events: any[]; selectedEventId: string; onSelectEvent: (id: string) => void }) {
  const [realtimeConnected, setRealtimeConnected] = useState(false)
  const [totalCheckedIn, setTotalCheckedIn] = useState(Number(stats.totalCheckedIn || 0))
  const [liveStream, setLiveStream] = useState<DashboardActivity[]>(stats.recentActivity || [])
  const seenLogs = useRef(new Set((stats.recentActivity || []).map(log => log.logId)))
  useEffect(() => {
    setTotalCheckedIn(Number(stats.totalCheckedIn || 0))
    setLiveStream(stats.recentActivity || [])
    seenLogs.current = new Set((stats.recentActivity || []).map(log => log.logId))
  }, [stats])

  useEffect(() => {
    const eventId = selectedEventId
    if (!eventId) return
    const handleCheckin = (update: CheckinUpdate) => {
      if (update.eventId !== eventId || seenLogs.current.has(update.logId)) return
      seenLogs.current.add(update.logId)
      // The scan outcome and the attendee's current status are separate facts.
      if (update.result === 'success' && update.checkedInDelta === 1) setTotalCheckedIn(v => v + 1)
      setLiveStream(curr => [
        {
          logId: update.logId,
          eventId: update.eventId,
          name: update.fullName,
          createdAt: update.createdAt,
          time: new Date(update.createdAt).toLocaleTimeString('vi-VN'),
          gate: update.gate || '—',
          result: update.result,
          errorMessage: update.errorMessage,
        },
        ...curr,
      ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 10))
    }
    setRealtimeConnected(false)
    return joinEvent(eventId, handleCheckin, setRealtimeConnected)
  }, [selectedEventId])

  const totalRegistered = Number(stats.totalRegistered || 0)
  const rate = totalRegistered ? Math.round((totalCheckedIn / totalRegistered) * 100) : 0

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2DDD0]">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#FF5A36] uppercase tracking-wider mb-1">
            <Broadcast size={16} weight="bold" />
            LIVE DISPATCH CONTROL
          </div>
          <h1 className="text-2xl font-black text-[#14211D] tracking-tight">Trung Tâm Điều Phối</h1>
          <p className="text-xs text-[#8E9893] mt-0.5">
            {realtimeConnected ? 'Đang nhận điểm danh trực tiếp' : 'Đang kết nối lại kênh điểm danh'} · {user.organizationName || user.email}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-mono text-[#8E9893]">Sự kiện:</label>
          <select
            value={selectedEventId}
            onChange={e => onSelectEvent(e.target.value)}
            className="px-3 py-2 text-xs font-semibold border border-[#E2DDD0] rounded-lg bg-[#FFFDF7] text-[#14211D] outline-none focus:border-[#FF5A36]"
          >
            {events.map(ev => (
              <option key={ev._id} value={ev._id}>
                {ev.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Operational Status Strip */}
      <div className="bg-[#FFFDF7] border border-[#E2DDD0] rounded-xl shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2DDD0]">
          {/* Registered */}
          <div className="p-5">
            <div className="flex items-center justify-between text-[#8E9893] mb-2">
              <span className="text-xs font-mono uppercase">Tổng Đăng Ký</span>
              <UsersThree size={18} className="text-[#14211D]" />
            </div>
            <div className="text-3xl font-black text-[#14211D] font-mono">{totalRegistered}</div>
            <div className="text-xs text-[#8E9893] mt-1">Dữ liệu từ máy chủ</div>
          </div>

          {/* Checked-in */}
          <div className="p-5 bg-[#F4F1E8]/40">
            <div className="flex items-center justify-between text-[#8E9893] mb-2">
              <span className="text-xs font-mono uppercase text-[#16845B] font-bold">Đã Điểm Danh</span>
              <CheckCircle size={18} weight="fill" className="text-[#16845B]" />
            </div>
            <div className="text-3xl font-black text-[#16845B] font-mono">{totalCheckedIn}</div>
            <div className="text-xs text-[#16845B] font-medium mt-1">
              Đang tiếp nhận lượt quét trực tiếp
            </div>
          </div>

          {/* Rate with Visual Bar */}
          <div className="p-5">
            <div className="flex items-center justify-between text-[#8E9893] mb-2">
              <span className="text-xs font-mono uppercase">Tỉ Lệ Có Mặt</span>
              <TrendUp size={18} className="text-[#FF5A36]" />
            </div>
            <div className="text-3xl font-black text-[#14211D] font-mono">{rate}%</div>
            <div className="w-full h-1.5 bg-[#E2DDD0] rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-[#FF5A36] rounded-full transition-all duration-500"
                style={{ width: `${rate}%` }}
              />
            </div>
          </div>

          {/* Revoked */}
          <div className="p-5">
            <div className="flex items-center justify-between text-[#8E9893] mb-2">
              <span className="text-xs font-mono uppercase">Vé Đã Thu Hồi</span>
              <WarningCircle size={18} className="text-[#C63D3D]" />
            </div>
            <div className="text-3xl font-black text-[#C63D3D] font-mono">{stats.revokedCount || 0}</div>
            <div className="text-xs text-[#8E9893] mt-1">Số vé đã hủy trong sự kiện</div>
          </div>
        </div>
      </div>

      {/* Live Activity Dispatch Log */}
      <div className="bg-[#FFFDF7] rounded-xl border border-[#E2DDD0] shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2DDD0] bg-[#F4F1E8] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16845B] animate-pulse" />
            <h3 className="text-xs font-bold text-[#14211D] uppercase font-mono tracking-wider">
              Nhật Ký Quét Thực Địa (Live Stream)
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#8E9893]">Tự động cập nhật tức thì</span>
        </div>

        {liveStream.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#8E9893] font-mono">
            Chưa có lượt quét nào phát sinh trong phiên trực hiện tại.
          </div>
        ) : (
          <div className="divide-y divide-[#E2DDD0]">
            {liveStream.map(log => (
              <div
                key={log.logId}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F4F1E8]/40 transition-colors text-xs"
              >
                <div className="flex items-center gap-3">
                  <div aria-hidden="true" className={`w-8 h-8 shrink-0 rounded-md flex items-center justify-center ${scanResultTone(log.result)}`}>
                    {log.result === 'success' ? <CheckCircle size={18} weight="fill" /> : <WarningCircle size={18} weight="fill" />}
                  </div>
                  <div>
                    <div className="font-bold text-[#14211D]">{log.name}</div>
                    <div className="text-[#8E9893] font-mono text-[11px]">
                      Cổng: <strong className="text-[#14211D]">{log.gate}</strong>
                    </div>
                    {log.errorMessage && <p className="mt-1 text-xs text-[#48534E] break-words">{log.errorMessage}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <ScanOutcomeBadge result={log.result} />
                  <span className="font-mono text-xs text-[#8E9893] whitespace-nowrap">{log.time}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
