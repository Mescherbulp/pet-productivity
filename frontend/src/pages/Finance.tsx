import { useState, useEffect, useRef, useCallback } from 'react';
import { Send, TrendingDown, TrendingUp, Trash2, WifiOff, Cloud } from 'lucide-react';
import toast from 'react-hot-toast';
import { getTransactions, addTransaction, suggestTags, deleteTransaction, type Transaction } from '../api/finance';
import { getOfflineQueue, addToOfflineQueue, removeFromOfflineQueue } from '../api/offlineQueue';
import { ApiError } from '../api/client';

type FinanceTransaction = Transaction & { isOffline?: boolean };

export default function Finance() {
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [inputText, setInputText] = useState('');
    const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Состояние сети
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollToBottom = useCallback(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), []);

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

  const getParsedOfflineTxs = useCallback((): FinanceTransaction[] => {
    const offlineQ = getOfflineQueue();
    return offlineQ.map(q => {
      const match = q.text.match(/^([+-]?\d+(?:\.\d+)?)\s+(.+)$/);
      return {
        id: q.id,
        amount: match ? parseFloat(match[1]) : 0,
        description: match ? match[2] : q.text,
        tags: [],
        created_at: q.created_at,
        isOffline: true
      };
    });
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const data = await getTransactions();
      const serverTxs = data ? data.reverse() : [];
      const offlineTxs = getParsedOfflineTxs();
      setTransactions([...serverTxs, ...offlineTxs]);
    } catch (error) {
      console.error('Failed to load online transactions, loading offline only', error);
      const offlineTxs = getParsedOfflineTxs();
      setTransactions(offlineTxs);
    } finally {
      setIsLoading(false);
    }
  }, [getParsedOfflineTxs]);

  // 3. Функция фоновой синхронизации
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
      void fetchHistory(); // Перезапрашиваем историю, чтобы получить настоящие ID от базы
    }
  }, [fetchHistory]);

  // 1. Слушаем статус сети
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

  // 2. Загрузка данных и локальной очереди
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    scrollToBottom();
  }, [transactions, scrollToBottom]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const currentText = inputText;
    setInputText('');

    if (!isOnline) {
      // --- ОФЛАЙН РЕЖИМ ---
      const tempId = `temp-${Date.now()}`;
      addToOfflineQueue({ id: tempId, text: currentText, created_at: new Date().toISOString() });
      toast('Сохранено локально', { icon: '☁️' });
      fetchHistory(); // Перерисовываем UI
      return;
    }

    // --- ОНЛАЙН РЕЖИМ ---
    try {
      const newTx = await addTransaction(currentText);
      setTransactions((prev) => [...prev, newTx]);
    } catch (error) {
      // Если словили сетевую ошибку даже когда isOnline === true (например, сервер упал)
      if (error instanceof TypeError) {
        const tempId = `temp-${Date.now()}`;
        addToOfflineQueue({ id: tempId, text: currentText, created_at: new Date().toISOString() });
        toast('Сервер недоступен. Сохранено локально', { icon: '☁️' });
        fetchHistory();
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
      fetchHistory();
      toast.success('Локальная транзакция удалена');
      return;
    }

    const previous = [...transactions];
    setTransactions(transactions.filter(tx => tx.id !== id));
    try {
      await deleteTransaction(id);
      toast.success('Транзакция удалена');
    } catch {
      setTransactions(previous);
      toast.error('Не удалось удалить');
    }
  };

  if (isLoading) return <div className="text-center mt-10">Загрузка...</div>;

  return (
    <div className="flex flex-col h-full relative">
      
      {/* Плашка "Нет сети" */}
      {!isOnline && (
        <div className="bg-red-500/20 text-red-400 text-xs font-bold text-center py-1 flex items-center justify-center gap-2">
          <WifiOff size={14} /> Работаем в офлайн-режиме
        </div>
      )}

      {/* Лента транзакций */}
      <div className="flex-1 overflow-y-auto pb-36 space-y-3 scrollbar-hide pt-2 px-2">
        {transactions.length === 0 ? (
          <div className="text-center text-gray-500 mt-10">Список пуст.</div>
        ) : (
          transactions.map((tx) => {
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
                      <span key={tag} className="text-xs bg-gray-900 text-blue-400 px-2 py-0.5 rounded-full">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
                <div className="text-[10px] text-gray-500 mt-1 text-right">
                  {new Date(tx.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Зона ввода */}
      <div className="absolute inset-x-0 bottom-0 z-10 pointer-events-none bg-gray-900 rounded-t-full">
        <div className="px-2 pb-2 -mt-2 pointer-events-auto">
          <div className="rounded-[1.5rem] border border-gray-700/80 bg-gray-900/95 backdrop-blur-md shadow-[0_-12px_40px_rgba(0,0,0,0.35)] px-2 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {/* --- НОВЫЙ БЛОК: Подсказки тегов --- */}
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
            {/* ----------------------------------- */}
            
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