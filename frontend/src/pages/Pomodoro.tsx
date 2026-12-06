import { useState, useEffect, useRef, useCallback } from 'react';
import { finishSession, getTodayStats } from '../api/pomodoro';
import { Play, Square, Pause, Target } from 'lucide-react';
import toast from 'react-hot-toast';

const STORAGE_KEY = 'pomodoro_timer_v1';
const DEFAULT_DURATION = 25;

interface StoredTimer {
  /** Момент окончания сессии (ms). null — таймер на паузе/остановлен. */
  endTime: number | null;
  /** Сколько секунд оставалось на момент сохранения. */
  timeLeft: number;
  /** Выбранная длительность в минутах. */
  duration: number;
}

function readStoredTimer(): StoredTimer | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTimer>;
    if (typeof parsed.duration !== 'number' || typeof parsed.timeLeft !== 'number') {
      return null;
    }
    return {
      endTime: typeof parsed.endTime === 'number' ? parsed.endTime : null,
      timeLeft: parsed.timeLeft,
      duration: parsed.duration,
    };
  } catch {
    return null;
  }
}

function saveStoredTimer(timer: StoredTimer | null) {
  try {
    if (timer) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // localStorage может быть недоступен (private mode) — таймер продолжит работать в памяти
  }
}

export default function Pomodoro() {
  const [selectedDuration, setSelectedDuration] = useState(DEFAULT_DURATION);
  const [timeLeft, setTimeLeft] = useState(DEFAULT_DURATION * 60);
  const [isRunning, setIsRunning] = useState(false);

  // Статистика
  const [todaySessions, setTodaySessions] = useState(0);

  const endTimeRef = useRef<number | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const data = await getTodayStats();
      setTodaySessions(data.total_sessions_today);
    } catch {
      // Сеть/сервер недоступны — не ломаем таймер из-за статистики
    }
  }, []);

  // Загружаем статистику при открытии и при возвращении на вкладку
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    const handleVisible = () => {
      if (document.visibilityState === 'visible') void loadStats();
    };
    document.addEventListener('visibilitychange', handleVisible);
    window.addEventListener('focus', loadStats);
    return () => {
      document.removeEventListener('visibilitychange', handleVisible);
      window.removeEventListener('focus', loadStats);
    };
  }, [loadStats]);

  // Восстанавливаем таймер после перезагрузки/закрытия вкладки.
  // Это разовая гидратация из localStorage — setState здесь оправдан.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const stored = readStoredTimer();
    if (!stored) return;

    if (stored.endTime != null && stored.endTime > Date.now()) {
      setSelectedDuration(stored.duration);
      setTimeLeft(Math.max(1, Math.ceil((stored.endTime - Date.now()) / 1000)));
      setIsRunning(true);
      endTimeRef.current = stored.endTime;
      return;
    }

    if (stored.endTime != null) {
      // Таймер завершился, пока вкладка была закрыта — засчитываем сессию.
      saveStoredTimer(null);
      void (async () => {
        try {
          await finishSession('Фокус сессия', stored.duration);
          toast.success(`Помидорка на ${stored.duration} мин засчитана`);
          await loadStats();
        } catch {
          toast.error('Не удалось сохранить завершённую сессию');
        }
      })();
      return;
    }

    setSelectedDuration(stored.duration);
    setTimeLeft(stored.timeLeft);
  }, [loadStats]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  };

  const handleSessionComplete = useCallback(async () => {
    setIsRunning(false);
    endTimeRef.current = null;
    setTimeLeft(selectedDuration * 60);
    saveStoredTimer(null);

    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Помидорка завершена!', {
        body: `Вы сфокусированно отработали ${selectedDuration} минут. Пора отдохнуть!`,
        icon: '/pwa-192x192.png',
      });
    }
    if ('vibrate' in navigator) {
      navigator.vibrate([200, 100, 200, 100, 500]);
    }

    try {
      await finishSession('Фокус сессия', selectedDuration);
      toast.success(`+1 помидорка (${selectedDuration} мин)`);
      await loadStats();
    } catch {
      toast.error('Ошибка сохранения сессии');
    }
  }, [selectedDuration, loadStats]);

  // Главный цикл таймера
  useEffect(() => {
    if (!isRunning) return;

    const tick = () => {
      if (!endTimeRef.current) return;

      const remaining = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setTimeLeft(remaining);

      if (remaining <= 0) {
        clearInterval(interval);
        void handleSessionComplete();
      }
    };

    const interval = setInterval(tick, 250);
    tick();

    return () => clearInterval(interval);
  }, [isRunning, handleSessionComplete]);

  const startTimer = () => {
    void requestNotificationPermission();

    const startRemaining = timeLeft > 0 ? timeLeft : selectedDuration * 60;
    const endTime = Date.now() + startRemaining * 1000;

    endTimeRef.current = endTime;
    setTimeLeft(startRemaining);
    setIsRunning(true);
    saveStoredTimer({ endTime, timeLeft: startRemaining, duration: selectedDuration });
  };

  const pauseTimer = () => {
    const remaining = endTimeRef.current
      ? Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
      : timeLeft;

    endTimeRef.current = null;
    setIsRunning(false);
    setTimeLeft(remaining);
    saveStoredTimer({ endTime: null, timeLeft: remaining, duration: selectedDuration });
  };

  const stopTimer = () => {
    if (!window.confirm('Прервать текущую помидорку? Прогресс будет потерян.')) return;

    endTimeRef.current = null;
    setIsRunning(false);
    setTimeLeft(selectedDuration * 60);
    saveStoredTimer(null);
  };

  const handleDurationChange = (value: number) => {
    setSelectedDuration(value);
    if (!isRunning) {
      setTimeLeft(value * 60);
      saveStoredTimer({ endTime: null, timeLeft: value * 60, duration: value });
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Вычисления для SVG кольца
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  const totalSeconds = selectedDuration * 60;
  const strokeDashoffset = circumference - (timeLeft / totalSeconds) * circumference;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto p-4 scrollbar-hide lg:overflow-hidden lg:p-0">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-start gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-center lg:justify-center lg:gap-12">
        {/* Таймер */}
        <div className="flex flex-col items-center justify-center">
          <div className="mb-5 text-center">
            <h2 className="text-2xl font-bold text-emerald-400">Фокус</h2>
            <p className="mt-1 text-sm text-gray-400">Ни на что не отвлекайтесь</p>
          </div>

          {/* SVG Кольцо */}
          <div className="relative mb-6 flex aspect-square w-[min(70vw,17rem)] items-center justify-center sm:w-72">
            <svg viewBox="0 0 288 288" className="h-full w-full -rotate-90">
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
              <div className="font-mono text-4xl font-extrabold tracking-wider text-white sm:text-5xl">
                {formatTime(timeLeft)}
              </div>
            </div>
          </div>

          {/* Выбор времени (скрываем, когда таймер идет) */}
          <div className={`mb-6 w-full max-w-xs transition-opacity duration-300 ${isRunning ? 'pointer-events-none h-0 opacity-0' : 'opacity-100'}`}>
            <div className="mb-2 flex justify-between px-1 text-xs text-gray-400">
              <span>5 м</span>
              <span className="font-bold text-emerald-400">{selectedDuration} мин</span>
              <span>55 м</span>
            </div>
            <input
              type="range"
              min="5" max="55" step="5"
              value={selectedDuration}
              onChange={(e) => handleDurationChange(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-gray-700 accent-emerald-500"
            />
          </div>

          {/* Кнопки */}
          <div className="flex gap-5">
            {!isRunning ? (
              <button onClick={startTimer} className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-900/50 transition-transform hover:bg-emerald-500 active:scale-90">
                <Play size={28} className="ml-1" />
              </button>
            ) : (
              <button onClick={pauseTimer} className="flex h-16 w-16 items-center justify-center rounded-full bg-yellow-600 text-white shadow-lg shadow-yellow-900/50 transition-transform hover:bg-yellow-500 active:scale-90">
                <Pause size={28} />
              </button>
            )}

            <button
              onClick={stopTimer}
              disabled={timeLeft === selectedDuration * 60}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white transition-transform hover:bg-red-500 disabled:bg-gray-800 disabled:text-gray-600 active:scale-90"
            >
              <Square size={24} />
            </button>
          </div>
        </div>

        {/* Правая колонка: статистика и совет */}
        <div className="flex w-full flex-col gap-4">
          <div className="flex flex-col rounded-2xl border border-gray-700 bg-gray-800 p-5">
            <span className="mb-2 flex items-center gap-1 text-xs uppercase tracking-wider text-gray-400">
              <Target size={14} /> Сегодня закрыто
            </span>
            <div className="flex items-end gap-2">
              <span className="text-4xl font-bold text-emerald-400">{todaySessions}</span>
              <span className="pb-1 text-sm text-gray-400">🍅</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-gray-500">
              Каждая завершённая сессия сохраняется автоматически, даже если закрыть вкладку.
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-900/50 bg-emerald-950/20 p-5 text-sm leading-relaxed text-gray-400">
            <div className="mb-1 font-medium text-emerald-300">Совет</div>
            Уберите телефон и закройте лишние вкладки. Одна помидорка — одно дело.
          </div>
        </div>
      </div>
    </div>
  );
}
