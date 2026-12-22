import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { logoutRequest } from '../api/auth'
import { clearOfflineCache, useInstallPrompt, useOnlineStatus } from '../lib/pwa'
import { useDarkMode } from '../hooks/useDarkMode'
import { usePushNotifications } from '../hooks/usePushNotifications'
import { disablePush } from '../lib/push'
import { useAuthStore } from '../stores/auth-store'
import type { Role } from '../types'

interface NavItem {
  to: string
  labelKey: string
  roles: Role[]
  group?: string
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', roles: ['ADMIN', 'TEACHER', 'STUDENT', 'PARENT'] },
  { to: '/platform/dashboard', labelKey: 'nav.dashboard', roles: ['SUPER_ADMIN'] },
  { to: '/students', labelKey: 'nav.students', roles: ['ADMIN', 'TEACHER'] },
  { to: '/teachers', labelKey: 'nav.teachers', roles: ['ADMIN'] },
  { to: '/classes', labelKey: 'nav.classes', roles: ['ADMIN'] },
  { to: '/subjects', labelKey: 'nav.subjects', roles: ['ADMIN'] },
  { to: '/attendance', labelKey: 'nav.attendance', roles: ['ADMIN', 'TEACHER'] },
  { to: '/grades', labelKey: 'nav.grades', roles: ['ADMIN', 'TEACHER'] },
  { to: '/platform/schools', labelKey: 'nav.platformSchools', roles: ['SUPER_ADMIN'] },
  { to: '/platform/plans', labelKey: 'nav.platformPlans', roles: ['SUPER_ADMIN'] },

  { to: '/terms', labelKey: 'nav.terms', roles: ['ADMIN'], group: 'nav.groupAdmin' },
  { to: '/rooms', labelKey: 'nav.rooms', roles: ['ADMIN', 'TEACHER'], group: 'nav.groupAdmin' },
  { to: '/timetable', labelKey: 'nav.timetable', roles: ['ADMIN', 'TEACHER', 'STUDENT'], group: 'nav.groupAdmin' },

  {
    to: '/staff-attendance',
    labelKey: 'nav.staffAttendance',
    roles: ['ADMIN', 'TEACHER'],
    group: 'nav.groupStaff',
  },

  { to: '/grading-settings', labelKey: 'nav.gradingSettings', roles: ['ADMIN'], group: 'nav.groupAcademic' },
  {
    to: '/report-comments',
    labelKey: 'nav.reportComments',
    roles: ['ADMIN', 'TEACHER'],
    group: 'nav.groupAcademic',
  },
  { to: '/syllabi', labelKey: 'nav.syllabi', roles: ['ADMIN', 'TEACHER'], group: 'nav.groupAcademic' },
  { to: '/lesson-plans', labelKey: 'nav.lessonPlans', roles: ['ADMIN', 'TEACHER'], group: 'nav.groupAcademic' },
  {
    to: '/exams',
    labelKey: 'nav.exams',
    roles: ['ADMIN', 'TEACHER', 'STUDENT', 'PARENT'],
    group: 'nav.groupAcademic',
  },
  {
    to: '/assignments',
    labelKey: 'nav.assignments',
    roles: ['ADMIN', 'TEACHER', 'STUDENT'],
    group: 'nav.groupAcademic',
  },

  {
    to: '/messages',
    labelKey: 'nav.messages',
    roles: ['ADMIN', 'TEACHER', 'STUDENT', 'PARENT'],
    group: 'nav.groupCommunication',
  },
  {
    to: '/announcements',
    labelKey: 'nav.announcements',
    roles: ['ADMIN', 'TEACHER', 'STUDENT', 'PARENT'],
    group: 'nav.groupCommunication',
  },
  {
    to: '/meetings',
    labelKey: 'nav.meetings',
    roles: ['ADMIN', 'TEACHER', 'PARENT'],
    group: 'nav.groupCommunication',
  },

  { to: '/fee-structures', labelKey: 'nav.feeStructures', roles: ['ADMIN'], group: 'nav.groupFinance' },
  { to: '/invoices', labelKey: 'nav.invoices', roles: ['ADMIN'], group: 'nav.groupFinance' },
  { to: '/expenses', labelKey: 'nav.expenses', roles: ['ADMIN'], group: 'nav.groupFinance' },
  { to: '/reports', labelKey: 'nav.reports', roles: ['ADMIN'], group: 'nav.groupFinance' },
]

export function AppLayout() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user, refreshToken, clear } = useAuthStore()
  const { isDark, toggle } = useDarkMode()
  const [menuOpen, setMenuOpen] = useState(false)
  const online = useOnlineStatus()
  const install = useInstallPrompt()
  const push = usePushNotifications()

  const items = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role))

  async function handleLogout() {
    // Avant de perdre la session : sinon l'appareil resterait abonné au compte déconnecté.
    await disablePush({ server: true }).catch(() => undefined)
    if (refreshToken) {
      await logoutRequest(refreshToken).catch(() => undefined)
    }
    clear()
    void clearOfflineCache()
    navigate('/login', { replace: true })
  }

  function changeLanguage(lng: string) {
    void i18n.changeLanguage(lng)
  }

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {menuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 md:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-y-auto border-r border-slate-200 bg-white px-4 py-6 transition-transform dark:border-slate-800 dark:bg-slate-900 md:static md:w-60 md:shrink-0 md:translate-x-0 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <h1 className="mb-8 px-2 text-lg font-semibold text-slate-900 dark:text-white">{t('app.name')}</h1>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map((item, index) => (
            <div key={item.to}>
              {item.group && item.group !== items[index - 1]?.group && (
                <p className="mt-4 px-3 pb-1 text-xs font-semibold uppercase text-slate-400 dark:text-slate-500">
                  {t(item.group)}
                </p>
              )}
              <NavLink
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                {t(item.labelKey)}
              </NavLink>
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={t('nav.openMenu')}
              className="rounded-lg border border-slate-300 px-3 py-1 text-sm dark:border-slate-700 dark:text-white md:hidden"
            >
              ☰
            </button>
            <span className="hidden text-sm text-slate-500 dark:text-slate-400 sm:inline">
              {user ? t(`roles.${user.role}`) : null}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <select
              value={i18n.language.startsWith('en') ? 'en' : 'fr'}
              onChange={(e) => changeLanguage(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="fr">{t('language.fr')}</option>
              <option value="en">{t('language.en')}</option>
            </select>
            {install && (
              <button
                type="button"
                onClick={() => void install()}
                className="rounded-lg border border-indigo-300 px-3 py-1 text-sm text-indigo-700 dark:border-indigo-500/40 dark:text-indigo-300"
              >
                {t('common.install')}
              </button>
            )}
            {push.state !== 'unavailable' && (
              <button
                type="button"
                onClick={() => void push.toggle()}
                disabled={push.busy || push.state === 'denied'}
                aria-pressed={push.state === 'on'}
                aria-label={t(push.state === 'on' ? 'notifications.disable' : 'notifications.enable')}
                title={t(
                  push.state === 'denied'
                    ? 'notifications.denied'
                    : push.state === 'on'
                      ? 'notifications.disable'
                      : 'notifications.enable',
                )}
                className="rounded-lg border border-slate-300 px-3 py-1 text-sm disabled:opacity-50 dark:border-slate-700 dark:text-white"
              >
                {push.state === 'on' ? '🔔' : '🔕'}
              </button>
            )}
            <button
              type="button"
              onClick={toggle}
              className="rounded-lg border border-slate-300 px-3 py-1 text-sm dark:border-slate-700 dark:text-white"
            >
              {isDark ? '☀️' : '🌙'}
            </button>
            <span className="hidden text-sm text-slate-700 dark:text-slate-200 sm:inline">
              {user?.firstName} {user?.lastName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-slate-900 px-3 py-1 text-sm text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
            >
              {t('common.logout')}
            </button>
          </div>
        </header>

        {!online && (
          <div role="status" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
            {t('common.offline')}
          </div>
        )}

        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
