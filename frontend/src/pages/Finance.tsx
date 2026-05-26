import { useState, useEffect, useRef } from 'react';
import { Send, TrendingDown, TrendingUp, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { getTransactions, addTransaction, deleteTransaction, type Transaction } from '../api/finance';

export default function Finance() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Ссылка на конец списка, чтобы авто-скроллить вниз, как в мессенджерах
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Загружаем историю при открытии страницы
  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const data = await getTransactions();
        // Сервер отдает свежие первыми (DESC), а в чате мы хотим видеть их внизу, поэтому переворачиваем массив
        setTransactions(data ? data.reverse() : []);
      } catch (error) {
        console.error('Failed to load transactions', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchHistory();
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [transactions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const currentText = inputText;
    setInputText(''); // Мгновенно очищаем инпут для лучшего UX

    try {
      const newTx = await addTransaction(currentText);
      // Добавляем новую транзакцию в конец списка
      setTransactions((prev) => [...prev, newTx]);
    } catch (error) {
      console.error('Failed to add transaction', error);
      // Если ошибка, возвращаем текст обратно в инпут
      try {
      const newTx = await addTransaction(currentText);
      setTransactions((prev) => [...prev, newTx]);
      } catch (error) {
        setInputText(currentText);
        toast.error('Ошибка формата (напр: -150 Кофе #еда)');
      }
    }
  };

  const handleDelete = async (id: string) => {
  // Оптимистичное удаление из UI
  const previous = [...transactions];
  setTransactions(transactions.filter(tx => tx.id !== id));
  
  try {
    await deleteTransaction(id);
    toast.success('Транзакция удалена');
  } catch (error) {
    // Если на сервере ошибка - возвращаем как было
    setTransactions(previous);
    toast.error('Не удалось удалить транзакцию');
  }
  };

  if (isLoading) return <div className="text-center mt-10">Загрузка...</div>;

  return (
    <div className="flex flex-col h-full relative">
      
      {/* Зона ленты транзакций */}
      <div className="flex-1 overflow-y-auto pb-20 space-y-3 scrollbar-hide">
        {transactions.length === 0 ? (
          <div className="text-center text-gray-500 mt-10">
            Список пуст. Добавьте первую транзакцию!<br/>
            <span className="text-sm">Например: -500 Такси #транспорт</span>
          </div>
        ) : (
          transactions.map((tx) => {
            const isIncome = tx.amount > 0;
            return (
              // Добавляем group, чтобы показывать корзину при наведении/активности
              <div 
                key={tx.id} 
                className={`group relative p-3 rounded-2xl max-w-[85%] ${
                  isIncome 
                    ? 'bg-emerald-900/40 border border-emerald-800/50 self-start mr-auto' 
                    : 'bg-gray-800 border border-gray-700 self-end ml-auto'
                }`}
              >
                {/* Кнопка удаления (Абсолютное позиционирование сбоку) */}
                <button 
                  onClick={() => handleDelete(tx.id)}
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

      {/* Зона ввода (прилеплена к низу) */}
      <div className="absolute bottom-0 left-0 right-0 bg-gray-900 pt-2 border-t border-gray-800">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="-150 Кофе #еда"
            className="flex-1 bg-gray-800 text-white rounded-full py-3 px-4 focus:outline-none focus:ring-1 focus:ring-blue-500 border border-gray-700"
            autoComplete="off"
          />
          <button 
            type="submit" 
            disabled={!inputText.trim()}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white p-3 rounded-full transition-colors flex items-center justify-center"
          >
            <Send size={20} />
          </button>
        </form>
      </div>

    </div>
  );
}