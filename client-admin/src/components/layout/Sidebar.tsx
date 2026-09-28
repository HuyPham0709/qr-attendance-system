import React from 'react'
import { Screen } from '../../types'
import { AuthUser, logoutApi } from '../../services/authService'
import { navForRole, AdminRole } from '../../utils/rbac'
import {
  Gauge,
  CalendarBlank,
  UsersThree,
  ShieldCheck,
  Buildings,
  SignOut,
  QrCode,
  Broadcast
} from '@phosphor-icons/react'

const SCREEN_ICONS: Record<Screen, React.ReactNode> = {
  login: null,
  dashboard: <Gauge size={18} />,
  events: <CalendarBlank size={18} />,
  attendees: <UsersThree size={18} />,
  'staff-audit': <ShieldCheck size={18} />,
  organizations: <Buildings size={18} />,
}

const ROLE_LABELS: Record<AuthUser['role'], string> = {
  super_admin: 'Super Admin',
  organizer: 'Ban Tổ Chức',
  scanner_staff: 'Nhân Viên Soát Vé',
}

function initialsFor(user: AuthUser) {
  const source = user.name?.trim() || user.email
  return source.slice(0, 2).toUpperCase()
}

interface SidebarProps {
  screen: Screen
  onNavigate: (s: Screen) => void
  user: AuthUser
  onLogout: () => void
}

export function Sidebar({ screen, onNavigate, user, onLogout }: SidebarProps) {
  async function handleLogout() {
    try {
      await logoutApi()
    } finally {
      onLogout()
    }
  }

  const role = user.role as AdminRole
  const navItems = navForRole(role)

  return (
    <aside className="w-64 h-screen bg-[#14211D] text-[#FFFDF7] flex flex-col shrink-0 relative z-20 border-r border-[#20332D]">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-[#20332D] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#FF5A36] text-white flex items-center justify-center font-black shadow-xs">
            <QrCode size={22} weight="bold" />
          </div>
          <div>
            <div className="text-[#FFFDF7] font-bold text-sm tracking-tight flex items-center gap-1.5">
              VENUE DESK
              <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B] inline-block animate-pulse" title="System Ready" />
            </div>
            <div className="text-[#8E9893] text-[11px] font-mono uppercase tracking-wider">Event Operations</div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-mono uppercase tracking-widest text-[#8E9893]">
          Bàn Điều Hành
        </div>
        {navItems.map(item => {
          const active = screen === item.id
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 relative cursor-pointer
                ${active
                  ? 'bg-[#20332D] text-[#FFFDF7] shadow-xs font-semibold'
                  : 'text-[#8E9893] hover:text-[#FFFDF7] hover:bg-[#1A2B25]'
                }`}
            >
              {active && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-[#FF5A36] rounded-r-full" />
              )}
              <span className={active ? 'text-[#FF5A36]' : 'text-[#8E9893]'}>
                {SCREEN_ICONS[item.id]}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Footer Profile */}
      <div className="p-3 border-t border-[#20332D] bg-[#0E1714]">
        <div className="flex items-center gap-3 p-2 rounded-lg bg-[#14211D] border border-[#20332D]">
          <div className="w-8 h-8 rounded-md bg-[#C7F36B] text-[#14211D] flex items-center justify-center text-xs font-mono font-bold shrink-0">
            {initialsFor(user)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[#FFFDF7] text-xs font-semibold truncate leading-tight">
              {user.name || ROLE_LABELS[user.role]}
            </div>
            <div className="text-[#8E9893] text-[10px] font-mono truncate">
              {ROLE_LABELS[user.role]} {user.organizationName ? `· ${user.organizationName}` : ''}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Đăng xuất"
            className="p-1.5 text-[#8E9893] hover:text-[#FF5A36] hover:bg-[#20332D] rounded-md transition-colors cursor-pointer"
          >
            <SignOut size={16} weight="bold" />
          </button>
        </div>
      </div>
    </aside>
  )
}
