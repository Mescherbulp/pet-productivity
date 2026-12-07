import { Fragment, useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { Send, TrendingDown, TrendingUp, Trash2, WifiOff, Cloud, X, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getTransactions,
  addTransaction,
  suggestTags,
  deleteTransaction,
  getTags,
  getDaySummary,
  type Transaction,
  type TagCount,
} from '../api/finance';
import { getOfflineQueue, addToOfflineQueue, removeFromOfflineQueue } from '../api/offlineQueue';
import { ApiError } from '../api/client';
import { formatMoney, formatDayLabel, toDayKey } from '../lib/format';

type FinanceTransaction = Transaction & { isOffline?: boolean };

const PAGE_SIZE = 50;

interface TagCloudProps {
  tags: TagCount[];
  activeTag: string | null;
  maxTagCount: number;
  onSelect: (tag: string) => void;
  onReset: () => void;
  variant: 'row' | 'panel';
}

function TagCloud({ tags, activeTag, maxTagCount, onSelect, onReset, variant }: TagCloudProps) {
  if (tags.length === 0) {
    return <p className="text-sm text-gray-500">Пока нет тегов — добавьте первую трату с #тегом.</p>;
  }

  return (
    <div className={variant === 'panel' ? 'flex flex-wrap gap-2' : 'flex flex-wrap items-center gap-1.5'}>
      {tags.map(({ tag, count }) => {
        const isActive = activeTag === tag;
        const fontSize = 0.78 + (count / maxTagCount) * 0.35;

        return (
          <button
            key={tag}
            type="button"
            onClick={() => onSelect(tag)}
            style={{ fontSize: `${fontSize}rem` }}
            className={`rounded-full border px-3 py-1 font-medium transition-colors ${
              isActive
                ? 'border-blue-400 bg-blue-500 text-white shadow-md shadow-blue-900/40'
                : 'border-gray-700 bg-gray-800/80 text-blue-300 hover:border-blue-500 hover:text-blue-200'
            }`}
            title={`Трат с тегом #${tag}: ${count}`}
          >
            #{tag}
            <span className={`ml-1 text-[0.65em] ${isActive ? 'text-blue-100' : 'text-gray-500'}`}>
              {count}
            </span>
          </button>
        );
      })}

      {activeTag && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded-full border border-gray-700 bg-gray-900 px-3 py-1 text-xs text-gray-400 transition-colors hover:text-white"
        >
          <X size={12} /> сбросить
        </button>
      )}
    </div>
  );
}

function DayDivider({
  dayKey,
  label,
  income,
  expense,
}: {
  dayKey: string;
  label: string;
  income: number;
  expense: number;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [summary, setSummary] = useState<{ income: number; expense: number } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const toggle = async () => {
    const next = !isOpen;
    setIsOpen(next);

    if (!next || summary || isLoading) return;

    setIsLoading(true);
    try {
      setSummary(await getDaySummary(dayKey));
    } catch (error) {
      console.error('Не удалось загрузить сумму за день', error);
      // Показываем хотя бы суммы по уже загруженной части ленты.
      setSummary({ income, expense });
    } finally {
      setIsLoading(false);
    }
  };

  const totals = summary ?? { income, expense };
  const hasIncome = totals.income > 0;
  const hasExpense = totals.expense > 0;

  return (
    <div className="flex items-center gap-3 py-1">
      <div className="h-px flex-1 bg-gray-800" />
      <div className="relative">
        {isOpen && (
          <div className="absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs shadow-xl">
            {isLoading && !summary ? (
              <span className="text-gray-400">Считаю...</span>
            ) : hasIncome || hasExpense ? (
              <>
                {hasExpense && <span className="text-red-400">−{formatMoney(totals.expense)}</span>}
                {hasIncome && (
                  <span className={hasExpense ? 'ml-2 text-emerald-400' : 'text-emerald-400'}>
                    +{formatMoney(totals.income)}
                  </span>
                )}
              </>
            ) : (
              <span className="text-gray-400">Нет трат</span>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => void toggle()}
          className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
            isOpen
              ? 'border-blue-500/40 bg-blue-500/10 text-blue-200'
              : 'border-gray-700/70 bg-gray-900/60 text-gray-400 hover:text-gray-200'
          }`}
          title="Показать сумму за день"
        >
          {label}
        </button>
      </div>
      <div className="h-px flex-1 bg-gray-800" />
    </div>
  );
}

export default function Finance() {
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [inputText, setInputText] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Состояние сети
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // Облако тегов и фильтр
  const [tagCloud, setTagCloud] = useState<TagCount[]>([]);
  const [activeTag, setActiveTag] = useState<string | null>(null);

  // Пагинация
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollToBottomRef = useRef(false);
  const scrollAnchorRef = useRef<{ height: number; top: number } | null>(null);
  const listVersionRef = useRef(0);

  // Суммы по дням для разделителей в ленте
  const dayTotals = useMemo(() => {
    const totals = new Map<string, { income: number; expense: number }>();

    for (const tx of transactions) {
      const key = toDayKey(new Date(tx.created_at));
      const entry = totals.get(key) ?? { income: 0, expense: 0 };
      if (tx.amount >= 0) {
        entry.income += tx.amount;
      } else {
        entry.expense += Math.abs(tx.amount);
      }
      totals.set(key, entry);
    }

    return totals;
  }, [transactions]);

  const scrollToBottom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, []);

  const getParsedOfflineTxs = useCallback((tagFilter: string | null): FinanceTransaction[] => {
    const offlineQ = getOfflineQueue();
    const parsed = offlineQ.map((q) => {
      const match = q.text.match(/^([+-]?\d+(?:\.\d+)?)\s+(.+)$/);
      const rawDescription = match ? match[2] : q.text;
      const tags = rawDescription.match(/#([^\s#]+)/g)?.map((tag) => tag.slice(1)) ?? [];
      const description = rawDescription.replace(/#([^\s#]+)/g, '').trim();

      return {
        id: q.id,
        amount: match ? parseFloat(match[1]) : 0,
        description,
        tags,
        created_at: q.created_at,
        isOffline: true,
      };
    });

    return tagFilter ? parsed.filter((tx) => tx.tags.includes(tagFilter)) : parsed;
  }, []);

  const fetchTags = useCallback(async () => {
    try {
      setTagCloud(await getTags());
    } catch (error) {
      console.error('Не удалось загрузить облако тегов', error);
    }
  }, []);

  const fetchLatest = useCallback(async (tag: string | null) => {
    const version = ++listVersionRef.current;
    scrollToBottomRef.current = true;
    scrollAnchorRef.current = null;
    setIsLoadingMore(false);

    try {
      const page = await getTransactions({ limit: PAGE_SIZE, tag });
      if (version !== listVersionRef.current) return;

      const serverTxs = [...page.transactions].reverse(); // сервер отдаёт новые -> старые
      const offlineTxs = getParsedOfflineTxs(tag);

      setTransactions([...serverTxs, ...offlineTxs]);
      setHasMore(page.has_more);
      setLoadError(false);
    } catch (error) {
      if (version !== listVersionRef.current) return;
      console.error('Failed to load online transactions, loading offline only', error);
      setTransactions(getParsedOfflineTxs(tag));
      setHasMore(false);
      setLoadError(true);
    } finally {
      if (version === listVersionRef.current) {
        setIsLoading(false);
      }
    }
  }, [getParsedOfflineTxs]);

  const loadOlder = useCallback(async () => {
    const container = scrollContainerRef.current;
    const oldest = transactions[0];

    if (!container || !hasMore || isLoadingMore || !oldest || oldest.isOffline) {
      return;
    }

    setIsLoadingMore(true);
    const version = listVersionRef.current;
    scrollAnchorRef.current = {
      height: container.scrollHeight,
      top: container.scrollTop,
    };

    try {
      const page = await getTransactions({
        limit: PAGE_SIZE,
        tag: activeTag,
        before: oldest.created_at,
        beforeId: oldest.id,
      });
      if (version !== listVersionRef.current) return;

      const older = [...page.transactions].reverse();

      setTransactions((prev) => [...older, ...prev]);
      setHasMore(page.has_more);
    } catch (error) {
      scrollAnchorRef.current = null;
      console.error('Не удалось загрузить более ранние траты', error);
      setLoadError(true);
    } finally {
      if (version === listVersionRef.current) {
        setIsLoadingMore(false);
      }
    }
  }, [activeTag, hasMore, isLoadingMore, transactions]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (container && container.scrollTop < 60) {
      void loadOlder();
    }
  };

  // Эффект автодополнения (Debounce)
  useEffect(() => {
    if (!isOnline || inputText.trim().length < 3) {
      return;
    }

    // Ищем описание (отрезаем сумму спереди, если она есть)
    const match = inputText.match(/^([+-]?\d+(?:\.\d+)?)\s+(.+)$/);
    const textToAnalyze = match ? match[2] : inputText;

    const timer = setTimeout(async () => {
      try {
        const tags = await suggestTags(textToAnalyze);

        // Отфильтровываем теги, которые пользователь УЖЕ написал сам
        const explicitTags = textToAnalyze.match(/#\w+/g)?.map(t => t.slice(1)) || [];
        const newSuggestions = tags.filter(t => !explicitTags.includes(t));

        setSuggestions(newSuggestions);
      } catch {
        console.error('Ошибка получения подсказок');
      }
    }, 300); // Ждем 300мс после того как юзер перестал печатать

    return () => clearTimeout(timer);
  }, [inputText, isOnline]);

  // 1. Фоновая синхронизация офлайн-очереди
  const syncOfflineData = useCallback(async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0) return;

    toast('Синхронизация данных...', { icon: '🔄' });
    let successCount = 0;

    for (const item of queue) {
      try {
        await addTransaction(item.text);
        removeFromOfflineQueue(item.id);
        successCount++;
      } catch (error) {
        console.error('Failed to sync item', item, error);
        // 4xx — запись точно невалидна, держать её в очереди бессмысленно.
        // Сетевые ошибки и 5xx оставляем до следующей попытки, чтобы не терять данные.
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          removeFromOfflineQueue(item.id);
        }
      }
    }

    if (successCount > 0) {
      toast.success(`Синхронизировано транзакций: ${successCount}`);
      void fetchLatest(activeTag);
      void fetchTags();
    }
  }, [activeTag, fetchLatest, fetchTags]);

  // 2. Слушаем статус сети
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void syncOfflineData(); // Как только сеть появилась - синхронизируем!
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncOfflineData]);

  // 3. Загрузка тегов
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchTags();
  }, [fetchTags]);

  // 4. Загрузка ленты (заново при смене фильтра)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchLatest(activeTag);
  }, [activeTag, fetchLatest]);

  // 5. Прокрутка вниз после загрузки свежих трат / добавления новой
  useEffect(() => {
    if (scrollToBottomRef.current) {
      scrollToBottomRef.current = false;
      scrollToBottom();
    }
  }, [transactions, scrollToBottom]);

  // 6. Сохраняем позицию скролла при подгрузке старых трат сверху
  useLayoutEffect(() => {
    const anchor = scrollAnchorRef.current;
    const container = scrollContainerRef.current;

    if (anchor && container) {
      container.scrollTop = container.scrollHeight - anchor.height + anchor.top;
      scrollAnchorRef.current = null;
    }
  }, [transactions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const currentText = inputText;
    setInputText('');
    setSuggestions([]);

    if (!isOnline) {
      // --- ОФЛАЙН РЕЖИМ ---
      const tempId = `temp-${Date.now()}`;
      addToOfflineQueue({ id: tempId, text: currentText, created_at: new Date().toISOString() });
      toast('Сохранено локально', { icon: '☁️' });
      void fetchLatest(activeTag);
      return;
    }

    // --- ОНЛАЙН РЕЖИМ ---
    try {
      const newTx = await addTransaction(currentText);
      void fetchTags();

      if (activeTag && !newTx.tags.includes(activeTag)) {
        toast(`Добавлено, но не входит в фильтр #${activeTag}`, { icon: '🔍' });
        return;
      }

      scrollToBottomRef.current = true;
      setTransactions((prev) => [...prev, newTx]);
    } catch (error) {
      // Если словили сетевую ошибку даже когда isOnline === true (например, сервер упал)
      if (error instanceof TypeError) {
        const tempId = `temp-${Date.now()}`;
        addToOfflineQueue({ id: tempId, text: currentText, created_at: new Date().toISOString() });
        toast('Сервер недоступен. Сохранено локально', { icon: '☁️' });
        void fetchLatest(activeTag);
      } else {
        setInputText(currentText);
        toast.error('Ошибка добавления. Проверьте формат');
      }
    }
  };

  const handleAddSuggestion = (tag: string) => {
    // Дописываем тег в конец инпута и ставим фокус
    setInputText(prev => prev + ` #${tag}`);
    // Убираем эту подсказку из списка
    setSuggestions(prev => prev.filter(t => t !== tag));
  };

  const handleDelete = async (id: string, isOffline?: boolean) => {
    if (isOffline) {
      // Удаляем из локальной очереди, если еще не отправили
      removeFromOfflineQueue(id);
      void fetchLatest(activeTag);
      toast.success('Локальная транзакция удалена');
      return;
    }

    const previous = transactions;
    setTransactions(transactions.filter(tx => tx.id !== id));
    try {
      await deleteTransaction(id);
      void fetchTags();
      toast.success('Транзакция удалена');
    } catch {
      setTransactions(previous);
      toast.error('Не удалось удалить');
    }
  };

  const handleTagClick = (tag: string) => {
    setActiveTag((current) => (current === tag ? null : tag));
  };

  if (isLoading) return <div className="text-center mt-10">Загрузка...</div>;

  const maxTagCount = Math.max(1, ...tagCloud.map((tag) => tag.count));

  return (
    <div className="flex h-full min-h-0 flex-col lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-6">
      {/* Облако тегов: слева от чата на широких экранах */}
      <aside className="hidden min-h-0 flex-col rounded-2xl border border-gray-800 bg-gray-900/60 p-4 lg:flex">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-gray-200">Облако тегов</h3>
          <span className="text-[11px] text-gray-500">{tagCloud.length}</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1 scrollbar-hide">
          <TagCloud
            tags={tagCloud}
            activeTag={activeTag}
            maxTagCount={maxTagCount}
            onSelect={handleTagClick}
            onReset={() => setActiveTag(null)}
            variant="panel"
          />
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-gray-500">
          Нажмите на тег, чтобы отфильтровать траты.
        </p>
      </aside>

      {/* Колонка чата */}
      <div className="relative flex h-full min-h-0 min-w-0 flex-col">
        {/* Плашка "Нет сети" */}
        {!isOnline && (
          <div className="flex items-center justify-center gap-2 bg-red-500/20 py-1 text-xs font-bold text-red-400">
            <WifiOff size={14} /> Работаем в офлайн-режиме
          </div>
        )}

        {/* Облако тегов на мобильных: с отступом-«подбородком» и разделителем */}
        {tagCloud.length > 0 && (
          <div className="border-b border-gray-800/70 px-2 pb-3 pt-2 lg:hidden">
            <TagCloud
              tags={tagCloud}
              activeTag={activeTag}
              maxTagCount={maxTagCount}
              onSelect={handleTagClick}
              onReset={() => setActiveTag(null)}
              variant="row"
            />
          </div>
        )}

        {/* Не удалось обновить ленту */}
        {isOnline && loadError && (
          <div className="flex items-center justify-center gap-2 border-b border-red-900/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
            Не удалось обновить ленту
            <button
              type="button"
              onClick={() => void fetchLatest(activeTag)}
              className="inline-flex items-center gap-1 rounded-full border border-red-500/30 px-2 py-0.5 font-semibold transition-colors hover:bg-red-500/20"
            >
              <RefreshCw size={12} /> Повторить
            </button>
          </div>
        )}

        {/* Лента транзакций */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 space-y-3 overflow-y-auto pb-36 pl-2 pr-2 pt-3 scrollbar-hide lg:pr-4"
        >
          {transactions.length === 0 ? (
            <div className="mt-10 text-center text-gray-500">
              {activeTag ? `Нет трат с тегом #${activeTag}` : 'Список пуст.'}
            </div>
          ) : (
            <>
              <div className="py-1 text-center text-[10px] text-gray-600">
                {isLoadingMore
                  ? 'Загрузка более ранних трат...'
                  : hasMore
                    ? 'Прокрутите вверх, чтобы загрузить ещё'
                    : 'Это все траты'}
              </div>

              {transactions.map((tx, index) => {
                const isIncome = tx.amount > 0;
                const txDate = new Date(tx.created_at);
                const dayKey = toDayKey(txDate);
                const previousDayKey = index > 0 ? toDayKey(new Date(transactions[index - 1].created_at)) : null;
                const showDayDivider = dayKey !== previousDayKey;
                const totals = dayTotals.get(dayKey) ?? { income: 0, expense: 0 };

                return (
                  <Fragment key={tx.id}>
                    {showDayDivider && (
                      <DayDivider
                        dayKey={dayKey}
                        label={formatDayLabel(txDate)}
                        income={totals.income}
                        expense={totals.expense}
                      />
                    )}
                    <div
                      className={`group relative max-w-[85%] rounded-2xl p-3 lg:max-w-md ${
                        isIncome
                          ? 'mr-auto self-start border border-emerald-800/50 bg-emerald-900/40'
                          : 'ml-auto self-end border border-gray-700 bg-gray-800'
                      } ${tx.isOffline ? 'border-dashed opacity-60' : ''}`} /* <-- Офлайн транзакции полупрозрачные и пунктирные */
                    >
                      <button
                        onClick={() => handleDelete(tx.id, tx.isOffline)}
                        className={`absolute top-1/2 -translate-y-1/2 rounded-full bg-red-500/10 p-2 text-red-400 opacity-0 transition-opacity group-hover:opacity-100 ${
                          isIncome ? '-right-10' : '-left-10'
                        }`}
                      >
                        <Trash2 size={18} />
                      </button>

                      <div className="mb-1 flex items-center gap-2">
                        {isIncome ? <TrendingUp size={16} className="text-emerald-400"/> : <TrendingDown size={16} className="text-red-400"/>}
                        <span className={`text-lg font-bold ${isIncome ? 'text-emerald-400' : 'text-gray-100'}`}>
                          {formatMoney(tx.amount)}
                        </span>
                        {tx.isOffline && <Cloud size={14} className="ml-auto text-gray-500" aria-label="Ожидает отправки" />}
                      </div>

                      <p className="text-sm text-gray-300">{tx.description}</p>

                      {tx.tags && tx.tags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {tx.tags.map(tag => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => handleTagClick(tag)}
                              className={`rounded-full px-2 py-0.5 text-xs transition-colors ${
                                activeTag === tag
                                  ? 'bg-blue-500 text-white'
                                  : 'bg-gray-900 text-blue-400 hover:bg-gray-700'
                              }`}
                            >
                              #{tag}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="mt-1 text-right text-[10px] text-gray-500">
                        {txDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </div>
                    </div>
                  </Fragment>
                );
              })}
            </>
          )}
        </div>

        {/* Зона ввода */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 rounded-t-full bg-gray-900">
          <div className="-mt-2 px-2 pb-2 pointer-events-auto">
            <div className="rounded-[1.5rem] border border-gray-700/80 bg-gray-900/95 px-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-12px_40px_rgba(0,0,0,0.35)] backdrop-blur-md">
              {/* --- Подсказки тегов --- */}
              {suggestions.length > 0 && (
                <div className="mb-2 flex gap-2 overflow-x-auto px-2 scrollbar-hide">
                  {suggestions.map(tag => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleAddSuggestion(tag)}
                      className="whitespace-nowrap rounded-full border border-blue-500/30 bg-blue-600/20 px-3 py-1 text-xs font-medium text-blue-400 transition-colors hover:bg-blue-600/40"
                    >
                      + #{tag}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => {
                    const value = e.target.value;
                    setInputText(value);
                    if (!isOnline || value.trim().length < 3) {
                      setSuggestions([]);
                    }
                  }}
                  placeholder={isOnline ? "-150 Кофе #еда" : "Записать офлайн..."}
                  className="flex-1 rounded-full border border-gray-700 bg-gray-800 px-4 py-3 text-white shadow-inner focus:outline-none focus:ring-1 focus:ring-blue-500"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="flex items-center justify-center rounded-full bg-blue-600 p-3 text-white shadow-lg shadow-blue-900/30 transition-colors hover:bg-blue-500 disabled:opacity-50"
                >
                  <Send size={20} />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
