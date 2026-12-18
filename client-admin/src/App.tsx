import React, { useEffect, useState, Suspense } from 'react'
import { Sidebar } from './components/layout/Sidebar'
import { TopBar } from './components/layout/TopBar'
import { LoginScreen } from './pages/LoginScreen'
import { Screen } from './types'
import { AuthUser, restoreSessionApi } from './services/authService'
import { canAccessScreen, defaultScreenFor, AdminRole } from './utils/rbac'
import { applyTheme, initialTheme } from './utils/theme'
import { Moon, Sun } from '@phosphor-icons/react'

// Code splitting các màn hình lớn để tối ưu hoá main bundle
const DashboardScreen = React.lazy(() => import('./pages/DashboardScreen').then(m => ({ default: m.DashboardScreen })))
const EventsScreen = React.lazy(() => import('./pages/EventsScreen').then(m => ({ default: m.EventsScreen })))
const AttendeesScreen = React.lazy(() => import('./pages/AttendeesScreen').then(m => ({ default: m.AttendeesScreen })))
const StaffAuditScreen = React.lazy(() => import('./pages/StaffAuditScreen').then(m => ({ default: m.StaffAuditScreen })))
const OrganizationsScreen = React.lazy(() => import('./pages/OrganizationsScreen').then(m => ({ default: m.OrganizationsScreen })))
const AccountsScreen = React.lazy(() => import('./pages/AccountsScreen').then(m => ({ default: m.AccountsScreen })))

function ScreenLoadingFallback() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <svg className="animate-spin h-5 w-5 text-[#FF5A36]" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
        <span>Đang nạp phân hệ...</span>
      </div>
    </div>
  )
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('login')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [theme, setTheme] = useState(initialTheme)

  useEffect(() => { applyTheme(theme) }, [theme])
  const toggleTheme = () => setTheme(current => current === 'dark' ? 'light' : 'dark')

  useEffect(() => {
    let cancelled = false
    restoreSessionApi()
      .then((restoredUser) => {
        if (cancelled) return
        if (restoredUser && restoredUser.role !== 'scanner_staff') {
          setUser(restoredUser)
          setScreen(defaultScreenFor(restoredUser.role as AdminRole))
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false)
      })
    return () => { cancelled = true }
  }, [])

  const handleLogin = (authedUser: AuthUser) => {
    setUser(authedUser)
    setScreen(defaultScreenFor(authedUser.role as AdminRole))
  }

  const handleLogout = () => {
    setUser(null)
    setScreen('login')
  }

  if (checkingSession) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="text-sm text-slate-500">Đang khôi phục phiên đăng nhập...</div>
      </div>
    )
  }

  if (!user) {
    return <><button type="button" aria-label={theme === 'dark' ? 'Bật giao diện sáng' : 'Bật giao diện tối'} onClick={toggleTheme} className="theme-toggle fixed top-4 right-4 z-50" title="Đổi giao diện">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button><LoginScreen onLogin={handleLogin} /></>
  }

  const role = user.role as AdminRole
  const safeScreen: Screen = canAccessScreen(role, screen) ? screen : defaultScreenFor(role)

  function handleNavigate(next: Screen) {
    if (!canAccessScreen(role, next)) return
    setScreen(next)
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 md:flex-row">
      <Sidebar screen={safeScreen} onNavigate={handleNavigate} user={user} onLogout={handleLogout} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TopBar user={user} theme={theme} onToggleTheme={toggleTheme} />
        <main className="flex-1 overflow-y-auto">
          <Suspense fallback={<ScreenLoadingFallback />}>
            {safeScreen === 'dashboard' && <DashboardScreen user={user} />}
            {safeScreen === 'events' && <EventsScreen user={user} />}
            {safeScreen === 'attendees' && <AttendeesScreen user={user} />}
            {safeScreen === 'staff-audit' && <StaffAuditScreen user={user} />}
            {safeScreen === 'organizations' && <OrganizationsScreen />}
            {safeScreen === 'accounts' && <AccountsScreen user={user} />}
          </Suspense>
        </main>
      </div>
    </div>
  )
}
