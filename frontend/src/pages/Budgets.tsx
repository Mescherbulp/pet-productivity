import { useCallback, useEffect, useMemo, useState } from 'react';
import { PiggyBank, Plus, RefreshCw, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { deleteBudget, getBudgets, setBudget, type Budget } from '../api/budget';
import { getTags, type TagCount } from '../api/finance';
import { formatMoney } from '../lib/format';

const monthFormatter = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });

interface BudgetRow {
  budget: Budget;
  percent: number;
  remaining: number;
  isOver: boolean;
}

function progressColor(percent: number, isOver: boolean) {
  if (isOver) return 'bg-red-500';
  if (percent >= 75) return 'bg-amber-400';
  return 'bg-emerald-500';
}

export default function Budgets() {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState('');
  const [limitInput, setLimitInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadBudgets = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getBudgets();
      setBudgets(data);
      setError(null);
    } catch (err) {
      console.error('Failed to load budgets', err);
      setError('Не удалось загрузить бюджеты');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadTags = useCallback(async () => {
    try {
      setTags(await getTags());
    } catch (err) {
      console.error('Failed to load tags', err);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadBudgets();
    void loadTags();
  }, [loadBudgets, loadTags]);

  const rows = useMemo<BudgetRow[]>(
    () =>
      budgets.map((budget) => {
        const percent = budget.monthly_limit > 0 ? (budget.spent / budget.monthly_limit) * 100 : 0;
        return {
          budget,
          percent,
          remaining: budget.monthly_limit - budget.spent,
          isOver: budget.spent > budget.monthly_limit,
        };
      }),
    [budgets],
  );

  const budgetByTag = useMemo(
    () => new Map(budgets.map((budget) => [budget.tag, budget])),
    [budgets],
  );

  const totalLimit = budgets.reduce((sum, budget) => sum + budget.monthly_limit, 0);
  const totalSpent = budgets.reduce((sum, budget) => sum + budget.spent, 0);
  const overCount = rows.filter((row) => row.isOver).length;

  const handleSelectTag = (tag: string) => {
    setSelectedTag(tag);
    const existing = budgetByTag.get(tag);
    setLimitInput(existing ? String(existing.monthly_limit) : '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTag) {
      toast.error('Выберите тег');
      return;
    }

    const limit = Number(limitInput.replace(',', '.'));
    if (!Number.isFinite(limit) || limit <= 0) {
      toast.error('Введите лимит больше нуля');
      return;
    }

    setIsSaving(true);
    try {
      await setBudget(selectedTag, limit);
      toast.success('Бюджет сохранён');
      setSelectedTag('');
      setLimitInput('');
      await loadBudgets();
    } catch (err) {
      console.error('Failed to save budget', err);
      toast.error(err instanceof Error ? err.message : 'Не удалось сохранить бюджет');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteBudget(id);
      setBudgets((prev) => prev.filter((budget) => budget.id !== id));
      toast.success('Бюджет удалён');
    } catch (err) {
      console.error('Failed to delete budget', err);
      toast.error('Не удалось удалить бюджет');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-4 pb-8 scrollbar-hide lg:px-0 lg:py-0">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Бюджеты</h1>
          <p className="mt-1 text-sm text-gray-400">
            {monthFormatter.format(new Date())} · лимиты по вашим тегам
          </p>
        </div>
        <div className="rounded-2xl border border-gray-800 bg-gray-900/60 px-3 py-2 text-right">
          <div className="text-[10px] uppercase tracking-wider text-gray-500">Потрачено</div>
          <div className="text-sm font-semibold text-gray-100">
            {formatMoney(totalSpent)}
            <span className="text-gray-500"> / {formatMoney(totalLimit)}</span>
          </div>
        </div>
      </header>

      {error && (
        <div className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-red-900/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
          <button
            type="button"
            onClick={() => void loadBudgets()}
            className="inline-flex items-center gap-1 rounded-full border border-red-500/30 px-2 py-0.5 font-semibold transition-colors hover:bg-red-500/20"
          >
            <RefreshCw size={12} /> Повторить
          </button>
        </div>
      )}

      {overCount > 0 && (
        <div className="mb-4 rounded-xl border border-red-900/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          Превышен лимит в {overCount} {overCount === 1 ? 'бюджете' : 'бюджетах'}. Траты помечены красным.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        {/* Форма */}
        <form
          onSubmit={handleSubmit}
          className="h-fit rounded-2xl border border-gray-800 bg-gray-900/60 p-4"
        >
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-200">
            <Plus size={16} /> Лимит по тегу
          </h2>

          <label className="mb-1 block text-[11px] uppercase tracking-wider text-gray-500">Тег</label>
          <select
            value={selectedTag}
            onChange={(e) => handleSelectTag(e.target.value)}
            disabled={tags.length === 0}
            className="mb-3 w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100 outline-none focus:border-amber-500/60 disabled:opacity-50"
          >
            <option value="">
              {tags.length === 0 ? 'Сначала добавьте трату с тегом' : 'Выберите тег'}
            </option>
            {tags.map((tag) => (
              <option key={tag.tag} value={tag.tag}>
                #{tag.tag} ({tag.count}){budgetByTag.has(tag.tag) ? ' · лимит есть' : ''}
              </option>
            ))}
          </select>

          <label className="mb-1 block text-[11px] uppercase tracking-wider text-gray-500">
            Лимит на месяц, ₽
          </label>
          <input
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            inputMode="decimal"
            placeholder="например 20000"
            className="mb-4 w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100 outline-none focus:border-amber-500/60"
          />

          <button
            type="submit"
            disabled={isSaving || tags.length === 0}
            className="w-full rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-gray-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Сохраняю...' : budgetByTag.has(selectedTag) ? 'Обновить лимит' : 'Сохранить'}
          </button>

          <p className="mt-3 text-[11px] leading-relaxed text-gray-500">
            Бюджеты необязательны. Выберите существующий тег — лимит можно изменить в любой момент.
          </p>
        </form>

        {/* Список бюджетов */}
        <div>
          {isLoading ? (
            <div className="mt-10 text-center text-sm text-gray-400">Загрузка бюджетов...</div>
          ) : rows.length === 0 && !error ? (
            <div className="mt-10 flex flex-col items-center gap-2 text-center text-gray-400">
              <PiggyBank size={36} className="text-gray-600" />
              <p className="text-sm">Пока лимитов нет.</p>
              <p className="max-w-xs text-xs text-gray-500">
                Добавьте трату с #тегом, а затем задайте по нему месячный лимит.
              </p>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map(({ budget, percent, remaining, isOver }) => {
                const width = Math.min(percent, 100);
                return (
                  <li
                    key={budget.id}
                    className={`group rounded-2xl border p-4 ${
                      isOver
                        ? 'border-red-900/60 bg-red-950/30'
                        : 'border-gray-800 bg-gray-900/60'
                    }`}
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-gray-100">
                          #{budget.tag}
                        </div>
                        <div className="mt-0.5 text-[11px] text-gray-500">
                          {Math.round(percent)}% лимита
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDelete(budget.id)}
                        disabled={deletingId === budget.id}
                        className="rounded-lg p-1.5 text-gray-500 opacity-60 transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-30 lg:opacity-0 lg:group-hover:opacity-100"
                        aria-label={`Удалить бюджет для тега ${budget.tag}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div className="mb-2 h-2 overflow-hidden rounded-full bg-gray-800">
                      <div
                        className={`h-full rounded-full transition-all ${progressColor(percent, isOver)}`}
                        style={{ width: `${width}%` }}
                      />
                    </div>

                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className={isOver ? 'font-semibold text-red-300' : 'text-gray-300'}>
                        {formatMoney(budget.spent)}
                        <span className="text-gray-500"> из {formatMoney(budget.monthly_limit)}</span>
                      </span>
                    </div>

                    <div className={`mt-1 text-[11px] ${isOver ? 'text-red-400' : 'text-gray-500'}`}>
                      {isOver
                        ? `Перерасход на ${formatMoney(Math.abs(remaining))}`
                        : `Осталось ${formatMoney(remaining)}`}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
