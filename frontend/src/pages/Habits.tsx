import { useState, useEffect, useCallback } from 'react';
import { Target, Plus, Check, Edit2, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { getHabits, createHabit, toggleHabit, updateHabit, deleteHabit, type Habit } from '../api/habit';


// Вспомогательная функция для генерации последних 7 дней
const getLast7Days = () => {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    
    // Форматируем в YYYY-MM-DD с учетом локального часового пояса (чтобы совпадало с бэкендом)
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    
    // Короткое имя для UI (например: "Вс", "Пн")
    const label = d.toLocaleDateString('ru-RU', { weekday: 'short' }); 
    const dayNum = d.getDate();
    
    days.push({ dateStr, label, dayNum, isToday: i === 0 });
  }
  return days;
};

export default function Habits() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  
  const days = getLast7Days();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const fetchHabits = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getHabits();
      setHabits(data || []);
      setError(null);
    } catch (err) {
      console.error('Failed to load habits', err);
      setError('Не удалось загрузить привычки');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchHabits();
  }, [fetchHabits]);

  const handleAddHabit = async (e: React.SubmitEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    try {
      // За каждую привычку даем по умолчанию 10 очков
      const newHabit = await createHabit(newTitle, 10);
      setHabits([...habits, newHabit]);
      setNewTitle('');
    } catch (error) {
      console.error('Failed to create habit', error);
      toast.error('Не удалось добавить привычку');
    }
  };

  const handleDeleteHabit = async (id: string) => {
    if (!window.confirm('Удалить привычку и всю историю её выполнения?')) return;
    
    const previous = [...habits];
    setHabits(habits.filter(h => h.id !== id));
    
    try {
      await deleteHabit(id);
      toast.success('Привычка удалена');
    } catch {
      setHabits(previous);
      toast.error('Не удалось удалить');
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editTitle.trim()) return;
    
    // Оптимистичное обновление UI
    const previous = [...habits];
    setHabits(habits.map(h => h.id === id ? { ...h, title: editTitle } : h));
    setEditingId(null);
    
    try {
      await updateHabit(id, editTitle);
      toast.success('Сохранено');
    } catch {
      setHabits(previous);
      toast.error('Ошибка сохранения');
    }
  };

  const handleToggle = async (habitId: string, dateStr: string, currentStatus: boolean) => {
    const newStatus = !currentStatus;

    // Оптимистичный UI: сразу меняем стейт, не дожидаясь ответа сервера
    setHabits(prevHabits => 
      prevHabits.map(h => {
        if (h.id !== habitId) return h;
        
        const dates = h.completed_dates || [];
        const newDates = newStatus 
          ? [...dates, dateStr] // добавляем дату
          : dates.filter(d => d !== dateStr); // удаляем дату
          
        return { ...h, completed_dates: newDates };
      })
    );

    // Фоновая отправка на сервер
    try {
      await toggleHabit(habitId, dateStr, newStatus);
    } catch (error) {
      console.error('Failed to toggle habit', error);
      // Если сервер вернул ошибку - откатываем UI обратно (в реальном проекте тут нужно вернуть старый стейт)
      fetchHabits(); 
    }
  };

  if (isLoading) return <div className="text-center mt-10">Загрузка трекера...</div>;

  if (error) {
    return (
      <div className="mt-10 flex flex-col items-center gap-3 px-4 text-center">
        <p className="text-sm text-gray-400">{error}</p>
        <button
          type="button"
          onClick={() => void fetchHabits()}
          className="rounded-xl border border-gray-700 bg-gray-800 px-4 py-2 text-sm font-semibold text-gray-200 transition-colors hover:bg-gray-700"
        >
          Повторить
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col space-y-6 overflow-y-auto p-4 pb-20 scrollbar-hide">
      
      <div className="text-center mb-2">
        <h2 className="text-2xl font-bold text-blue-400 flex items-center justify-center gap-2">
          <Target size={24} /> Трекер привычек
        </h2>
        <p className="text-gray-400 text-sm mt-1">Формируйте дисциплину каждый день</p>
      </div>

      {/* Форма добавления */}
      <form onSubmit={handleAddHabit} className="flex gap-2">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Новая привычка"
          className="flex-1 bg-gray-800 border border-gray-700 text-white rounded-xl px-4 py-3 focus:outline-none focus:border-blue-500"
        />
        <button 
          type="submit"
          disabled={!newTitle.trim()}
          className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 rounded-xl transition-colors"
        >
          <Plus size={24} />
        </button>
      </form>

      {/* Список привычек */}
      <div className="space-y-4">
        {habits.length === 0 ? (
          <div className="text-center text-gray-500 mt-10">У вас пока нет привычек.</div>
        ) : (
          habits.map(habit => (
            <div key={habit.id} className="bg-gray-800 border border-gray-700 rounded-2xl p-4 shadow-sm">
              {editingId === habit.id ? (
                <div className="flex items-center gap-2 mb-3">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="flex-1 bg-gray-900 border border-blue-500 text-white rounded-lg px-3 py-1.5 focus:outline-none text-sm"
                    autoFocus
                  />
                  <button onClick={() => handleSaveEdit(habit.id)} className="p-1.5 text-emerald-400 hover:bg-emerald-400/10 rounded-lg">
                    <Check size={18} />
                  </button>
                  <button onClick={() => setEditingId(null)} className="p-1.5 text-gray-400 hover:bg-gray-800 rounded-lg">
                    <X size={18} />
                  </button>
                </div>
              ) : (
                <div className="flex justify-between items-center mb-3 group">
                  <span className="font-semibold text-gray-100">{habit.title}</span>
                  
                  <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={() => { setEditingId(habit.id); setEditTitle(habit.title); }}
                      className="p-1.5 text-gray-400 hover:text-blue-400 transition-colors rounded-lg"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button 
                      onClick={() => handleDeleteHabit(habit.id)}
                      className="p-1.5 text-gray-400 hover:text-red-400 transition-colors rounded-lg mr-2"
                    >
                      <Trash2 size={16} />
                    </button>
                    <span className="text-xs bg-gray-900 text-blue-400 px-2 py-1 rounded-lg font-medium border border-gray-700">
                      +{habit.points} pts
                    </span>
                  </div>
                </div>
              )}

              {/* Сетка дней (7 дней) */}
              <div className="flex justify-between items-end gap-1">
                {days.map(day => {
                  const isCompleted = (habit.completed_dates || []).includes(day.dateStr);
                  
                  return (
                    <div key={day.dateStr} className="flex max-w-[72px] flex-1 flex-col items-center gap-1.5">
                      <span className={`text-[10px] ${day.isToday ? 'text-blue-400 font-bold' : 'text-gray-500'}`}>
                        {day.label}
                      </span>
                      
                      <button
                        onClick={() => handleToggle(habit.id, day.dateStr, isCompleted)}
                        className={`w-full aspect-square rounded-lg flex items-center justify-center transition-all ${
                          isCompleted 
                            ? 'bg-blue-500 border-blue-400 text-white shadow-md shadow-blue-900/50' 
                            : 'bg-gray-900 border-gray-700 border hover:border-gray-500'
                        }`}
                      >
                        {isCompleted && <Check size={16} strokeWidth={3} />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

    </div>
  );
}