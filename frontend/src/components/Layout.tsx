import { Outlet, NavLink } from 'react-router-dom';
import { Wallet, Timer, Target, BarChart2, PiggyBank } from 'lucide-react';

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Финансы',
    icon: Wallet,
    mobileActive: 'text-emerald-400',
    desktopActive: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  },
  {
    to: '/habits',
    label: 'Привычки',
    icon: Target,
    mobileActive: 'text-blue-400',
    desktopActive: 'border-blue-500/20 bg-blue-500/10 text-blue-300',
  },
  {
    to: '/pomodoro',
    label: 'Таймер',
    icon: Timer,
    mobileActive: 'text-rose-400',
    desktopActive: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  },
  {
    to: '/analytics',
    label: 'Сводка',
    icon: BarChart2,
    mobileActive: 'text-purple-400',
    desktopActive: 'border-purple-500/20 bg-purple-500/10 text-purple-300',
  },
  {
    to: '/budgets',
    label: 'Бюджеты',
    icon: PiggyBank,
    mobileActive: 'text-amber-400',
    desktopActive: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  },
];

export default function Layout() {
  return (
    <div className="flex h-screen bg-gray-900 font-sans text-gray-100">
      {/* Боковая навигация для широких экранов */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-gray-800 bg-gray-950/40 px-4 py-6 lg:flex">
        <div className="mb-8 px-2 text-xl font-bold tracking-wide">Productivity</div>

        <nav className="flex flex-col gap-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, desktopActive }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? desktopActive
                    : 'border-transparent text-gray-400 hover:bg-gray-800/70 hover:text-gray-200'
                }`
              }
            >
              <Icon size={20} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto px-2 text-xs text-gray-600">Be_better²</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Мобильная шапка */}
        <header className="sticky top-0 z-10 border-b border-gray-800 bg-gray-900 p-4 text-center text-xl font-bold tracking-wide lg:hidden">
          Productivity
        </header>

        <main className="relative min-h-0 flex-1 overflow-hidden lg:px-8 lg:py-6">
          <div className="mx-auto h-full w-full max-w-md lg:max-w-7xl">
            <Outlet />
          </div>
        </main>

        {/* Мобильная нижняя навигация */}
        <nav className="relative z-20 border-t border-gray-700 bg-gray-800 pb-safe lg:hidden">
          <div className="mx-auto flex max-w-md justify-around p-3">
            {NAV_ITEMS.map(({ to, label, icon: Icon, mobileActive }) => (
              <NavLink
                key={to}
                to={to}
                end
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 transition-colors ${
                    isActive ? mobileActive : 'text-gray-500 hover:text-gray-300'
                  }`
                }
              >
                <Icon size={24} />
                <span className="text-[10px] font-medium uppercase tracking-wider">{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
