import { Outlet, NavLink } from 'react-router-dom';
import { Wallet, Timer, Target, BarChart2 } from 'lucide-react'; // <-- Добавили Target


export default function Layout() {
  return (
    <div className="flex flex-col h-screen bg-gray-900 text-gray-100 font-sans">
      <header className="p-4 border-b border-gray-800 text-center font-bold text-xl tracking-wide bg-gray-900 sticky top-0 z-10">
        Productivity
      </header>

      <main className="flex-1 overflow-hidden relative max-w-md w-full mx-auto">
        <Outlet />
      </main>

      <nav className="bg-gray-800 border-t border-gray-700 pb-safe z-20 relative">
        <div className="max-w-md mx-auto flex justify-around p-3">
          
          <NavLink to="/" className={({ isActive }) => `flex flex-col items-center gap-1 transition-colors ${isActive ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-300'}`}>
            <Wallet size={24} />
            <span className="text-[10px] font-medium uppercase tracking-wider">Финансы</span>
          </NavLink>

          {/* --- НОВАЯ КНОПКА ТРЕКЕРА --- */}
          <NavLink to="/habits" className={({ isActive }) => `flex flex-col items-center gap-1 transition-colors ${isActive ? 'text-blue-400' : 'text-gray-500 hover:text-gray-300'}`}>
            <Target size={24} />
            <span className="text-[10px] font-medium uppercase tracking-wider">Привычки</span>
          </NavLink>
          {/* ----------------------------- */}

          <NavLink to="/pomodoro" className={({ isActive }) => `flex flex-col items-center gap-1 transition-colors ${isActive ? 'text-rose-400' : 'text-gray-500 hover:text-gray-300'}`}>
            <Timer size={24} />
            <span className="text-[10px] font-medium uppercase tracking-wider">Таймер</span>
          </NavLink>

          <NavLink to="/analytics" className={({ isActive }) => `flex flex-col items-center gap-1 transition-colors ${isActive ? 'text-purple-400' : 'text-gray-500 hover:text-gray-300'}`}>
            <BarChart2 size={24} />
            <span className="text-[10px] font-medium uppercase tracking-wider">Сводка</span>
          </NavLink>

        </div>
      </nav>
    </div>
  );
}