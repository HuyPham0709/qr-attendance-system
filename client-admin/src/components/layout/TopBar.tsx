import React from 'react'
import { Buildings, Moon, Sun } from '@phosphor-icons/react'
import { AuthUser } from '../../services/authService'
import { Theme } from '../../utils/theme'

export function TopBar({ user, theme, onToggleTheme }: { user: AuthUser; theme: Theme; onToggleTheme: () => void }) {
  return (
    <header className="h-14 bg-[#FFFDF7] border-b border-[#E2DDD0] flex items-center px-6 gap-4 shrink-0 sticky top-0 z-10">
      <div className="flex items-center gap-2 px-3 py-1.5 border border-[#E2DDD0] bg-[#F4F1E8] rounded-md text-xs font-semibold text-[#14211D]">
        <Buildings size={15} weight="bold" className="text-[#FF5A36]" />
        <span className="truncate max-w-[200px]">{user.role === 'super_admin' ? 'Quản trị hệ thống' : user.organizationName || 'Tổ chức sự kiện'}</span>
      </div>

      <div className="flex-1" />
      <button type="button" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Bật giao diện sáng' : 'Bật giao diện tối'} title="Đổi giao diện" className="theme-toggle">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
    </header>
  )
}
