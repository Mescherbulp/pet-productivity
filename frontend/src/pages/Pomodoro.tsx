import { useState, useEffect, useRef } from 'react';
import { finishSession, getTodayStats } from '../api/pomodoro';
import { Play, Square, Pause, Target } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Pomodoro() {
  // Настройки времени
  const [selectedDuration, setSelectedDuration] = useState(25); // В минутах
  const [timeLeft, setTimeLeft] = useState(selectedDuration * 60);
  const [isRunning, setIsRunning] = useState(false);
  
  // Статистика
  const [todaySessions, setTodaySessions] = useState(0);
  
  const endTimeRef = useRef<number | null>(null);

  // При изменении ползунка обновляем таймер (если он не запущен)
  useEffect(() => {
    if (!isRunning) {
      setTimeLeft(selectedDuration * 60);
    }
  }, [selectedDuration]);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const data = await getTodayStats();
      setTodaySessions(data.total_sessions_today);
    } catch (e) {
      console.error(e);
    }
  };

  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  };

  // Главный цикл таймера
  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(() => {
      if (!endTimeRef.current) return;

      const now = Date.now();
      const remaining = Math.max(0, Math.ceil((endTimeRef.current - now) / 1000));

      setTimeLeft(remaining);

      if (remaining <= 0) {
        clearInterval(interval);
        handleSessionComplete();
      }
    }, 200);

    return () => clearInterval(interval);
  }, [isRunning, selectedDuration]);

  const handleSessionComplete = async () => {
    setIsRunning(false);
    endTimeRef.current = null;
    setTimeLeft(selectedDuration * 60);
    
    // --- Уведомления и Вибрация ---
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Помидорка завершена!', {
        body: `Вы сфокусированно отработали ${selectedDuration} минут. Пора отдохнуть!`,
        icon: '/pwa-192x192.png'
      });
    }
    if ('vibrate' in navigator) {
      navigator.vibrate([200, 100, 200, 100, 500]); // Двойная вибрация
    }

    try {
      // Отправляем РЕАЛЬНОЕ количество минут на бэкенд
      await finishSession('Фокус сессия', selectedDuration);
      toast.success(`+1 помидорка (${selectedDuration} мин)`);
      fetchStats();
    } catch (err) {
      toast.error('Ошибка сохранения сессии');
    }
  };

  const startTimer = () => {
    requestNotificationPermission(); // Запрашиваем права при первом клике на Play (требование iOS/Android)
    endTimeRef.current = Date.now() + timeLeft * 1000;
    setIsRunning(true);
  };

  const pauseTimer = () => {
    setIsRunning(false);
    endTimeRef.current = null;
  };

  const stopTimer = () => {
    if (!window.confirm('Прервать текущую помидорку? Прогресс будет потерян.')) return;
    setIsRunning(false);
    endTimeRef.current = null;
    setTimeLeft(selectedDuration * 60);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Вычисления для SVG кольца
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  // Считаем прогресс относительно ВЫБРАННОГО времени
  const totalSeconds = selectedDuration * 60;
  const strokeDashoffset = circumference - (timeLeft / totalSeconds) * circumference;

  return (
    <div className="flex flex-col h-full items-center justify-center p-6">
      
      <div className="text-center mb-8">
        <h2 className="text-2xl font-bold text-emerald-400">Фокус</h2>
        <p className="text-gray-400 text-sm mt-1">Ни на что не отвлекайтесь</p>
      </div>

      {/* SVG Кольцо */}
      <div className="relative flex items-center justify-center mb-8">
        <svg className="w-72 h-72 transform -rotate-90">
          <circle cx="144" cy="144" r={radius} stroke="currentColor" strokeWidth="8" fill="transparent" className="text-gray-800" />
          <circle
            cx="144" cy="144" r={radius}
            stroke="currentColor" strokeWidth="8" fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="text-emerald-500 transition-all duration-200 linear"
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <div className="text-5xl font-extrabold text-white tracking-wider font-mono">
            {formatTime(timeLeft)}
          </div>
        </div>
      </div>

      {/* Выбор времени (Скрываем, когда таймер идет) */}
      <div className={`w-full max-w-xs mb-8 transition-opacity duration-300 ${isRunning ? 'opacity-0 pointer-events-none h-0' : 'opacity-100'}`}>
        <div className="flex justify-between text-gray-400 text-xs mb-2 px-1">
          <span>5 м</span>
          <span className="text-emerald-400 font-bold">{selectedDuration} мин</span>
          <span>55 м</span>
        </div>
        <input 
          type="range" 
          min="5" max="55" step="5"
          value={selectedDuration}
          onChange={(e) => setSelectedDuration(Number(e.target.value))}
          className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
      </div>

      {/* Кнопки */}
      <div className="flex gap-5 mb-12">
        {!isRunning ? (
          <button onClick={startTimer} className="bg-emerald-600 hover:bg-emerald-500 text-white w-16 h-16 rounded-full flex items-center justify-center shadow-lg shadow-emerald-900/50 transition-transform active:scale-90">
            <Play size={28} className="ml-1" />
          </button>
        ) : (
          <button onClick={pauseTimer} className="bg-yellow-600 hover:bg-yellow-500 text-white w-16 h-16 rounded-full flex items-center justify-center shadow-lg shadow-yellow-900/50 transition-transform active:scale-90">
            <Pause size={28} />
          </button>
        )}
        
        <button 
          onClick={stopTimer}
          disabled={timeLeft === selectedDuration * 60}
          className="bg-red-600 hover:bg-red-500 disabled:bg-gray-800 disabled:text-gray-600 text-white w-16 h-16 rounded-full flex items-center justify-center transition-transform active:scale-90"
        >
          <Square size={24} />
        </button>
      </div>

      {/* Статистика: Сессии за сегодня */}
      <div className="bg-gray-800 px-6 py-4 rounded-2xl border border-gray-700 flex flex-col items-center min-w-[150px]">
        <span className="text-gray-400 text-xs uppercase tracking-wider mb-1 flex items-center gap-1">
          <Target size={14}/> Сегодня закрыто
        </span>
        <div className="text-2xl font-bold text-emerald-400">
          {todaySessions} <span className="text-sm font-normal text-gray-400">пом.</span>
        </div>
      </div>

    </div>
  );
}