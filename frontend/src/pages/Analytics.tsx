import { useState, useEffect } from 'react';
import { BarChart2, TrendingUp, TrendingDown, Brain, Star, LogOut, Download, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { getSummary, type AnalyticsSummary } from '../api/analytics';
import { exportTransactionsCsv } from '../api/finance';
import { useAuth } from '../context/AuthContext';
import HabitHeatmap from '../components/HabitHeatmap';
import '../components/HabitHeatmap.css';
import { formatMoney } from '../lib/format';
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
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState(CURRENT_MONTH);
  const { logout } = useAuth(); // Берем функцию выхода из контекста

  useEffect(() => {
    let cancelled = false;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsRefreshing(true);
    setError(null);

    getSummary(formatMonthKey(selectedMonth))
      .then(data => {
        if (!cancelled) setSummary(data);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError('Не удалось загрузить сводку');
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedMonth, reloadKey]);

  const retry = () => {
    setError(null);
    setIsLoading(true);
    setReloadKey((key) => key + 1);
  };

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

  if (isLoading && !summary) return <div className="mt-10 text-center">Сбор данных...</div>;

  if (!summary) {
    return (
      <div className="mt-10 flex flex-col items-center gap-3 text-center">
        <p className="text-sm text-gray-400">{error ?? 'Не удалось загрузить сводку'}</p>
        <button
          type="button"
          onClick={retry}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-700 bg-gray-800 px-4 py-2 text-sm font-semibold text-gray-200 transition-colors hover:bg-gray-700"
        >
          <RefreshCw size={16} /> Повторить
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 pb-20 scrollbar-hide lg:p-0 lg:pb-0">
      {/* Шапка со статистикой и кнопками */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold text-white">
            <BarChart2 size={24} className="text-purple-400" /> Сводка
          </h2>
          <p className="mt-1 text-sm text-gray-400">Ваши достижения в цифрах</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-xs font-semibold text-gray-200 transition-colors hover:bg-gray-700"
            title="Выгрузить финансы в CSV"
          >
            <Download size={16} /> <span className="hidden sm:inline">CSV</span>
          </button>
          <button
            onClick={logout}
            className="rounded-xl border border-gray-700 bg-gray-800 p-2 text-gray-400 transition-colors hover:text-red-400"
            title="Выйти из аккаунта"
          >
            <LogOut size={20} />
          </button>
        </div>
      </div>

      {/* Переключение месяца для финансовой сводки */}
      <div className="mb-4 flex items-center justify-between rounded-2xl border border-gray-700 bg-gray-800 px-3 py-2">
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

      {error && (
        <div className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-red-900/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-1 rounded-full border border-red-500/30 px-2 py-0.5 font-semibold transition-colors hover:bg-red-500/20"
          >
            <RefreshCw size={12} /> Повторить
          </button>
        </div>
      )}

      {/* Дашборд: на мобильных — лента, на широких экранах — сетка на один экран */}
      <div className={`grid grid-cols-2 gap-4 transition-opacity xl:grid-cols-4 xl:gap-5 ${isRefreshing ? 'opacity-60' : 'opacity-100'}`}>
        {/* Доходы */}
        <div className="order-1 rounded-2xl border border-gray-700 bg-gray-800 p-4 shadow-sm xl:order-none xl:col-start-1 xl:row-start-1">
          <div className="mb-2 flex items-center gap-2 text-emerald-400">
            <TrendingUp size={18} />
            <span className="text-sm font-medium">Доходы (мес)</span>
          </div>
          <div className="text-xl font-bold text-white">{formatMoney(summary.income_this_month)}</div>
        </div>

        {/* Расходы */}
        <div className="order-2 rounded-2xl border border-gray-700 bg-gray-800 p-4 shadow-sm xl:order-none xl:col-start-2 xl:row-start-1">
          <div className="mb-2 flex items-center gap-2 text-red-400">
            <TrendingDown size={18} />
            <span className="text-sm font-medium">Расходы (мес)</span>
          </div>
          <div className="text-xl font-bold text-white">{formatMoney(summary.expense_this_month)}</div>
        </div>

        {/* График расходов — сразу под доходами и расходами на мобильных */}
        <div className="order-3 col-span-2 rounded-2xl border border-gray-700 bg-gray-800 p-5 transition-opacity xl:order-none xl:col-span-2 xl:col-start-1 xl:row-start-2">
          <h3 className="mb-4 text-sm font-medium text-gray-300">Структура расходов за месяц</h3>

          {summary.expenses_by_tag && summary.expenses_by_tag.length > 0 ? (
            <div className="h-64 w-full lg:h-72">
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
                    stroke="none"
                  >
                    {summary.expenses_by_tag.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => [formatMoney(value), 'Сумма']}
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
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-gray-500 lg:h-72">
              За этот месяц расходов нет
            </div>
          )}
        </div>

        {/* Карточка Таймера */}
        <div className="order-4 col-span-2 flex items-center gap-4 rounded-2xl border border-emerald-800/50 bg-gradient-to-br from-emerald-900/40 to-emerald-800/20 p-5 xl:order-none xl:col-span-1 xl:col-start-3 xl:row-start-1">
          <div className="rounded-full bg-emerald-500/20 p-3 text-emerald-400">
            <Brain size={28} />
          </div>
          <div>
            <div className="mb-1 text-sm font-medium text-gray-300">Всего в фокусе</div>
            <div className="whitespace-nowrap text-xl font-bold text-white">
              {Math.floor(summary.total_focused_minutes / 60)} ч. {summary.total_focused_minutes % 60} мин.
            </div>
          </div>
        </div>

        {/* Карточка Привычек */}
        <div className="order-5 col-span-2 flex items-center gap-4 rounded-2xl border border-blue-800/50 bg-gradient-to-br from-blue-900/40 to-blue-800/20 p-5 xl:order-none xl:col-span-1 xl:col-start-4 xl:row-start-1">
          <div className="rounded-full bg-blue-500/20 p-3 text-blue-400">
            <Star size={28} />
          </div>
          <div>
            <div className="mb-1 text-sm font-medium text-gray-300">Дисциплина</div>
            <div className="whitespace-nowrap text-xl font-bold text-white">
              {summary.total_habit_points} <span className="text-sm font-normal text-gray-400">pts</span>
            </div>
          </div>
        </div>

        {/* Карта активности */}
        <div className="order-6 col-span-2 xl:order-none xl:col-span-2 xl:col-start-3 xl:row-start-2">
          <HabitHeatmap />
        </div>
      </div>
    </div>
  );
}