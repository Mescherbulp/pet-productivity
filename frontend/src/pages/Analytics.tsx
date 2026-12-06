import { useState, useEffect } from 'react';
import { BarChart2, TrendingUp, TrendingDown, Brain, Star, LogOut, Download, ChevronLeft, ChevronRight } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { getSummary, type AnalyticsSummary } from '../api/analytics';
import { exportTransactionsCsv } from '../api/finance';
import { useAuth } from '../context/AuthContext';
import HabitHeatmap from '../components/HabitHeatmap';
import '../components/HabitHeatmap.css';
import toast from 'react-hot-toast';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#64748b'];

const monthLabelFormatter = new Intl.DateTimeFormat('ru-RU', {
  month: 'long',
  year: 'numeric',
});

function formatMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

const NOW = new Date();
const CURRENT_MONTH = new Date(NOW.getFullYear(), NOW.getMonth(), 1);
const CURRENT_MONTH_KEY = formatMonthKey(CURRENT_MONTH);

export default function Analytics() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(CURRENT_MONTH);
  const { logout } = useAuth(); // Берем функцию выхода из контекста

  useEffect(() => {
    let cancelled = false;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsRefreshing(true);

    getSummary(formatMonthKey(selectedMonth))
      .then(data => {
        if (!cancelled) setSummary(data);
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedMonth]);

  const monthLabel = monthLabelFormatter.format(selectedMonth);
  const isCurrentMonth = formatMonthKey(selectedMonth) === CURRENT_MONTH_KEY;

  const changeMonth = (delta: number) => {
    setSelectedMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const handleExportCsv = async () => {
    try {
      await exportTransactionsCsv();
      toast.success('CSV-файл скачивается');
    } catch {
      toast.error('Не удалось выгрузить CSV');
    }
  };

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

      {/* Переключение месяца для финансовой сводки */}
      <div className="flex items-center justify-between rounded-2xl border border-gray-700 bg-gray-800 px-3 py-2">
        <button
          type="button"
          onClick={() => changeMonth(-1)}
          className="rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-700 hover:text-white"
          aria-label="Предыдущий месяц"
        >
          <ChevronLeft size={20} />
        </button>

        <div className="text-center">
          <div className={`text-sm font-semibold capitalize text-white transition-opacity ${isRefreshing ? 'opacity-50' : ''}`}>
            {monthLabel}
          </div>
          <div className="text-[10px] text-gray-500">
            {isRefreshing ? 'обновление...' : 'финансы за месяц'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => changeMonth(1)}
          disabled={isCurrentMonth}
          className="rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Следующий месяц"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Карточки Финансов */}
      <div className={`grid grid-cols-2 gap-4 transition-opacity ${isRefreshing ? 'opacity-60' : 'opacity-100'}`}>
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
      {/* График расходов по категориям */}
      {summary.expenses_by_tag && summary.expenses_by_tag.length > 0 ? (
        <div className={`bg-gray-800 border border-gray-700 p-5 rounded-2xl transition-opacity ${isRefreshing ? 'opacity-60' : 'opacity-100'}`}>
          <h3 className="text-gray-300 text-sm font-medium mb-4">Структура расходов за месяц</h3>

          <div className="h-64 w-full">
            {/* ResponsiveContainer делает так, чтобы график сжимался под мобилки */}
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={summary.expenses_by_tag}
                  dataKey="total"
                  nameKey="tag"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  stroke="none" // Убираем белую обводку, чтобы в темной теме смотрелось круто
                >
                  {summary.expenses_by_tag.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  formatter={(value: number) => [`${value} ₽`, 'Сумма']} 
                  contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Legend 
                  verticalAlign="bottom" 
                  height={36} 
                  wrapperStyle={{ fontSize: '12px', color: '#9ca3af' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className={`bg-gray-800 border border-gray-700 p-5 rounded-2xl text-center text-sm text-gray-500 transition-opacity ${isRefreshing ? 'opacity-60' : 'opacity-100'}`}>
          За этот месяц расходов нет
        </div>
      )}

      <HabitHeatmap />

      <div className="flex justify-end px-1 pt-1">
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-full border border-gray-700 bg-gray-800 px-3 py-2 text-xs font-semibold text-gray-200 transition-colors hover:bg-gray-700"
        >
          <Download size={14} /> Выгрузка финансов в CSV
        </button>
      </div>
    </div> 
  );
}