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
  accounts: <UsersThree size={18} />,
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
    <aside className="relative z-20 flex w-full shrink-0 flex-col border-b border-[#20332D] bg-[#14211D] text-[#FFFDF7] md:h-screen md:w-64 md:border-b-0 md:border-r">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[#20332D] px-3 py-2 md:px-5 md:py-5">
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
        <button type="button" onClick={handleLogout} aria-label="Đăng xuất" className="flex min-h-12 min-w-12 items-center justify-center rounded-lg text-[#FFFDF7] hover:bg-[#20332D] focus-visible:outline-2 focus-visible:outline-[#FF5A36] md:hidden"><SignOut size={20} weight="bold" /></button>
      </div>

      {/* Navigation */}
      <nav className="flex shrink-0 gap-1 overflow-x-auto px-2 py-2 md:block md:flex-1 md:space-y-1 md:overflow-y-auto md:px-3 md:py-4">
        <div className="hidden px-3 pb-2 text-[10px] font-mono uppercase tracking-widest text-[#8E9893] md:block">
          Bàn Điều Hành
        </div>
        {navItems.map(item => {
          const active = screen === item.id
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`relative flex min-h-12 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-medium transition-all duration-150 cursor-pointer md:w-full md:gap-3 md:px-3.5 md:py-2.5 md:text-sm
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
      <div className="hidden border-t border-[#20332D] bg-[#0E1714] p-3 md:block">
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
