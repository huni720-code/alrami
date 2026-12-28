import { CalendarDays, List, Plus, Settings } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/calendar', label: '달력', Icon: CalendarDays },
  { to: '/list', label: '목록', Icon: List },
  { to: '/add', label: '적기', Icon: Plus },
  { to: '/settings', label: '설정', Icon: Settings },
]

export default function Layout({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <>
      <main className={`mx-auto pb-28 ${wide ? 'max-w-lg lg:max-w-5xl' : 'max-w-lg'}`}>{children}</main>
      <nav aria-label="메뉴" className="fixed inset-x-0 bottom-0 z-20 border-t border-ink bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-lg">
          {TABS.map(({ to, label, Icon }) => (
            <NavLink
              key={to} to={to}
              className={({ isActive }) =>
                `flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-sm ${isActive ? 'font-bold text-ink' : 'text-ink2'}`}
            >
              {({ isActive }) => (
                <>
                  <Icon size={24} strokeWidth={isActive ? 2.5 : 1.75} aria-hidden />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  )
}
