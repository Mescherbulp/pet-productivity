import { useState, useEffect, useRef } from 'react';
import { finishSession, getTodayStats } from '../api/pomodoro';
import { Play, Square, Pause } from 'lucide-react';

const WORK_TIME = 1 * 60; // 25 минут в секундах

export default function Pomodoro() {
  const [timeLeft, setTimeLeft] = useState(WORK_TIME);
  const [isRunning, setIsRunning] = useState(false);
  const [todayMinutes, setTodayMinutes] = useState(0);
  
  // Храним время окончания таймера в useRef, чтобы оно не сбрасывалось при рендерах
  const endTimeRef = useRef<number | null>(null);

  // Загрузка статистики за день при открытии вкладки
  useEffect(() => {
    getTodayStats().then(data => setTodayMinutes(data?.total_minutes_today ?? 0)).catch(console.error);
  }, []);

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
    }, 200); // Обновляем 5 раз в секунду для плавности

    return () => clearInterval(interval);
  }, [isRunning]);

  const handleSessionComplete = async () => {
    setIsRunning(false);
    endTimeRef.current = null;
    setTimeLeft(WORK_TIME);
    
    // Пытаемся сохранить сессию на бэкенд
    try {
      await finishSession('Фокус сессия', WORK_TIME / 60);
      const stats = await getTodayStats();
      setTodayMinutes(stats?.total_minutes_today ?? 0);
      // Если браузер поддерживает уведомления, здесь можно было бы вызвать new Notification()
      alert('Сессия завершена! Вы отлично поработали.');
    } catch (err) {
      console.error('Ошибка сохранения сессии', err);
    }
  };

  const startTimer = () => {
    // Если запускаем впервые или после паузы
    endTimeRef.current = Date.now() + timeLeft * 1000;
    setIsRunning(true);
  };

  const pauseTimer = () => {
    setIsRunning(false);
    endTimeRef.current = null;
  };

  const stopTimer = () => {
    setIsRunning(false);
    endTimeRef.current = null;
    setTimeLeft(WORK_TIME);
  };

  // Вычисления для SVG кольца
  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (timeLeft / WORK_TIME) * circumference;

  return (
    <div className="flex flex-col h-full items-center justify-center p-6">
      
      <div className="text-center mb-8">
        <h2 className="text-2xl font-bold text-emerald-400">Pomodoro</h2>
        <p className="text-gray-400 text-sm mt-1">Сфокусируйтесь на задаче</p>
      </div>

      {/* SVG Кольцо таймера */}
      <div className="relative flex items-center justify-center mb-10">
        <svg className="w-72 h-72 transform -rotate-90">
          {/* Фоновое кольцо */}
          <circle
            cx="144" cy="144" r={radius}
            stroke="currentColor" strokeWidth="8" fill="transparent"
            className="text-gray-800"
          />
          {/* Заполняющееся кольцо */}
          <circle
            cx="144" cy="144" r={radius}
            stroke="currentColor" strokeWidth="8" fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="text-emerald-500 transition-all duration-200 linear"
          />
        </svg>
        {/* Текст времени в центре */}
        <div className="absolute text-5xl font-extrabold text-white tracking-wider font-mono">
          {formatTime(timeLeft)}
        </div>
      </div>

      {/* Кнопки управления */}
      <div className="flex gap-6 mb-12">
        {!isRunning ? (
          <button 
            onClick={startTimer}
            className="bg-emerald-600 hover:bg-emerald-500 text-white w-16 h-16 rounded-full flex items-center justify-center shadow-lg shadow-emerald-900/50 transition-all active:scale-95"
          >
            <Play size={28} className="ml-1" />
          </button>
        ) : (
          <button 
            onClick={pauseTimer}
            className="bg-yellow-600 hover:bg-yellow-500 text-white w-16 h-16 rounded-full flex items-center justify-center shadow-lg shadow-yellow-900/50 transition-all active:scale-95"
          >
            <Pause size={28} />
          </button>
        )}
        
        <button 
          onClick={stopTimer}
          disabled={timeLeft === WORK_TIME}
          className="bg-red-600 hover:bg-red-500 disabled:bg-gray-800 disabled:text-gray-600 text-white w-16 h-16 rounded-full flex items-center justify-center transition-all active:scale-95"
        >
          <Square size={24} />
        </button>
      </div>

      {/* Статистика за день */}
      <div className="bg-gray-800 px-6 py-4 rounded-2xl border border-gray-700 flex flex-col items-center">
        <span className="text-gray-400 text-sm mb-1">Сфокусировано сегодня</span>
        <span className="text-2xl font-bold text-emerald-400">{todayMinutes} <span className="text-sm font-normal text-gray-300">мин</span></span>
      </div>

    </div>
  );
}