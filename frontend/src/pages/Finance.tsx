import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { Send, TrendingDown, TrendingUp, Trash2, WifiOff, Cloud, X } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getTransactions,
  addTransaction,
  suggestTags,
  deleteTransaction,
  getTags,
  type Transaction,
  type TagCount,
} from '../api/finance';
import { getOfflineQueue, addToOfflineQueue, removeFromOfflineQueue } from '../api/offlineQueue';
import { ApiError } from '../api/client';

type FinanceTransaction = Transaction & { isOffline?: boolean };

const PAGE_SIZE = 50;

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

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollToBottomRef = useRef(false);
  const scrollAnchorRef = useRef<{ height: number; top: number } | null>(null);
  const listVersionRef = useRef(0);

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
    } catch (error) {
      if (version !== listVersionRef.current) return;
      console.error('Failed to load online transactions, loading offline only', error);
      setTransactions(getParsedOfflineTxs(tag));
      setHasMore(false);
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
    <div className="flex flex-col h-full relative">
      {/* Плашка "Нет сети" */}
      {!isOnline && (
        <div className="bg-red-500/20 text-red-400 text-xs font-bold text-center py-1 flex items-center justify-center gap-2">
          <WifiOff size={14} /> Работаем в офлайн-режиме
        </div>
      )}

      {/* Облако тегов */}
      {tagCloud.length > 0 && (
        <div className="px-2 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {tagCloud.map(({ tag, count }) => {
              const isActive = activeTag === tag;
              const fontSize = 0.78 + (count / maxTagCount) * 0.35;

              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleTagClick(tag)}
                  style={{ fontSize: `${fontSize}rem` }}
                  className={`rounded-full border px-3 py-1 font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-500 border-blue-400 text-white shadow-md shadow-blue-900/40'
                      : 'bg-gray-800/80 border-gray-700 text-blue-300 hover:border-blue-500 hover:text-blue-200'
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
                onClick={() => setActiveTag(null)}
                className="inline-flex items-center gap-1 rounded-full border border-gray-700 bg-gray-900 px-3 py-1 text-xs text-gray-400 transition-colors hover:text-white"
              >
                <X size={12} /> сбросить
              </button>
            )}
          </div>
        </div>
      )}

      {/* Лента транзакций */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto pb-36 space-y-3 scrollbar-hide pt-2 px-2"
      >
        {transactions.length === 0 ? (
          <div className="text-center text-gray-500 mt-10">
            {activeTag ? `Нет трат с тегом #${activeTag}` : 'Список пуст.'}
          </div>
        ) : (
          <>
            <div className="text-center text-gray-600 text-[10px] py-1">
              {isLoadingMore
                ? 'Загрузка более ранних трат...'
                : hasMore
                  ? 'Прокрутите вверх, чтобы загрузить ещё'
                  : 'Это все траты'}
            </div>

            {transactions.map((tx) => {
              const isIncome = tx.amount > 0;
              return (
                <div
                  key={tx.id}
                  className={`group relative p-3 rounded-2xl max-w-[85%] ${
                    isIncome
                      ? 'bg-emerald-900/40 border border-emerald-800/50 self-start mr-auto'
                      : 'bg-gray-800 border border-gray-700 self-end ml-auto'
                  } ${tx.isOffline ? 'opacity-60 border-dashed' : ''}`} /* <-- Офлайн транзакции полупрозрачные и пунктирные */
                >
                  <button
                    onClick={() => handleDelete(tx.id, tx.isOffline)}
                    className={`absolute top-1/2 -translate-y-1/2 p-2 bg-red-500/10 text-red-400 rounded-full opacity-0 group-hover:opacity-100 transition-opacity ${
                      isIncome ? '-right-10' : '-left-10'
                    }`}
                  >
                    <Trash2 size={18} />
                  </button>

                  <div className="flex items-center gap-2 mb-1">
                    {isIncome ? <TrendingUp size={16} className="text-emerald-400"/> : <TrendingDown size={16} className="text-red-400"/>}
                    <span className={`font-bold text-lg ${isIncome ? 'text-emerald-400' : 'text-gray-100'}`}>
                      {tx.amount} ₽
                    </span>
                    {tx.isOffline && <Cloud size={14} className="text-gray-500 ml-auto" aria-label="Ожидает отправки" />}
                  </div>

                  <p className="text-gray-300 text-sm">{tx.description}</p>

                  {tx.tags && tx.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {tx.tags.map(tag => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleTagClick(tag)}
                          className={`text-xs px-2 py-0.5 rounded-full transition-colors ${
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
                  <div className="text-[10px] text-gray-500 mt-1 text-right">
                    {new Date(tx.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* Зона ввода */}
      <div className="absolute inset-x-0 bottom-0 z-10 pointer-events-none bg-gray-900 rounded-t-full">
        <div className="px-2 pb-2 -mt-2 pointer-events-auto">
          <div className="rounded-[1.5rem] border border-gray-700/80 bg-gray-900/95 backdrop-blur-md shadow-[0_-12px_40px_rgba(0,0,0,0.35)] px-2 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {/* --- Подсказки тегов --- */}
            {suggestions.length > 0 && (
              <div className="flex gap-2 mb-2 px-2 overflow-x-auto scrollbar-hide">
                {suggestions.map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleAddSuggestion(tag)}
                    className="bg-blue-600/20 text-blue-400 border border-blue-500/30 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors hover:bg-blue-600/40"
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
                className="flex-1 bg-gray-800 text-white rounded-full py-3 px-4 focus:outline-none focus:ring-1 focus:ring-blue-500 border border-gray-700 shadow-inner"
                autoComplete="off"
              />
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white p-3 rounded-full transition-colors flex items-center justify-center shadow-lg shadow-blue-900/30"
              >
                <Send size={20} />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
