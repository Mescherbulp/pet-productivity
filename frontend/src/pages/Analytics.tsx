import { useState, useEffect } from 'react';
import { BarChart2, TrendingUp, TrendingDown, Brain, Star, LogOut } from 'lucide-react';
import { getSummary, type AnalyticsSummary } from '../api/analytics';
import { useAuth } from '../context/AuthContext';

export default function Analytics() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { logout } = useAuth(); // Берем функцию выхода из контекста

  useEffect(() => {
    getSummary()
      .then(data => setSummary(data))
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading || !summary) return <div className="text-center mt-10">Сбор данных...</div>;

  return (
    <div className="flex flex-col h-full overflow-y-auto pb-20 p-4 space-y-6 scrollbar-hide">
      
      {/* Шапка со статистикой и кнопкой выхода */}
      <div className="flex justify-between items-center mb-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart2 size={24} className="text-purple-400" /> Сводка
          </h2>
          <p className="text-gray-400 text-sm mt-1">Ваши достижения в цифрах</p>
        </div>
        <button 
          onClick={logout}
          className="p-2 bg-gray-800 border border-gray-700 text-gray-400 hover:text-red-400 rounded-xl transition-colors"
          title="Выйти из аккаунта"
        >
          <LogOut size={20} />
        </button>
      </div>

      {/* Карточки Финансов */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-800 border border-gray-700 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center gap-2 text-emerald-400 mb-2">
            <TrendingUp size={18} />
            <span className="text-sm font-medium">Доходы (мес)</span>
          </div>
          <div className="text-xl font-bold text-white">{summary.income_this_month} ₽</div>
        </div>

        <div className="bg-gray-800 border border-gray-700 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center gap-2 text-red-400 mb-2">
            <TrendingDown size={18} />
            <span className="text-sm font-medium">Расходы (мес)</span>
          </div>
          <div className="text-xl font-bold text-white">{summary.expense_this_month} ₽</div>
        </div>
      </div>

      {/* Карточка Таймера */}
      <div className="bg-gradient-to-br from-emerald-900/40 to-emerald-800/20 border border-emerald-800/50 p-5 rounded-2xl flex items-center gap-4">
        <div className="bg-emerald-500/20 p-3 rounded-full text-emerald-400">
          <Brain size={28} />
        </div>
        <div>
          <div className="text-gray-300 text-sm font-medium mb-1">Всего времени в фокусе</div>
          <div className="text-2xl font-bold text-white">
            {Math.floor(summary.total_focused_minutes / 60)} ч. {summary.total_focused_minutes % 60} мин.
          </div>
        </div>
      </div>

      {/* Карточка Привычек */}
      <div className="bg-gradient-to-br from-blue-900/40 to-blue-800/20 border border-blue-800/50 p-5 rounded-2xl flex items-center gap-4">
        <div className="bg-blue-500/20 p-3 rounded-full text-blue-400">
          <Star size={28} />
        </div>
        <div>
          <div className="text-gray-300 text-sm font-medium mb-1">Очки дисциплины</div>
          <div className="text-2xl font-bold text-white">
            {summary.total_habit_points} <span className="text-sm font-normal text-gray-400">pts</span>
          </div>
        </div>
      </div>

    </div>
  );
}