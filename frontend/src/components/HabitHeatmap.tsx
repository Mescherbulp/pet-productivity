import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getHabitHeatmap, type HabitHeatmapDatapoint } from '../api/habit';
import './HabitHeatmap.css';

const WEEKDAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const monthLabelFormatter = new Intl.DateTimeFormat('ru-RU', {
  month: 'long',
  year: 'numeric',
});

const longDateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function formatDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function getCalendarDays(month: Date) {
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const startOffset = (monthStart.getDay() + 6) % 7;
  const endOffset = 6 - ((monthEnd.getDay() + 6) % 7);

  const gridStart = new Date(monthStart);
  gridStart.setDate(monthStart.getDate() - startOffset);

  const gridEnd = new Date(monthEnd);
  gridEnd.setDate(monthEnd.getDate() + endOffset);

  const days: Date[] = [];
  const cursor = new Date(gridStart);

  while (cursor <= gridEnd) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return days;
}

export default function HabitHeatmap() {
  const [data, setData] = useState<HabitHeatmapDatapoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const touchStartX = useRef<number | null>(null);

  const countsByDate = useMemo(() => {
    return data.reduce<Record<string, number>>((accumulator, point) => {
      accumulator[point.date] = (accumulator[point.date] ?? 0) + point.count;
      return accumulator;
    }, {});
  }, [data]);

  const calendarDays = useMemo(() => getCalendarDays(visibleMonth), [visibleMonth]);

  const monthLabel = monthLabelFormatter.format(visibleMonth);

  useEffect(() => {
    getHabitHeatmap()
      .then(setData)
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return <div className="text-center text-gray-500">Загрузка календаря...</div>;
  }

  const goToPreviousMonth = () => {
    setVisibleMonth((currentMonth) => new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setVisibleMonth((currentMonth) => new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const todayKey = formatDateKey(new Date());

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;

    const touchEndX = event.changedTouches[0]?.clientX;
    if (touchEndX === undefined) return;

    const deltaX = touchEndX - touchStartX.current;
    const swipeThreshold = 50;

    if (deltaX <= -swipeThreshold) {
      goToNextMonth();
    } else if (deltaX >= swipeThreshold) {
      goToPreviousMonth();
    }

    touchStartX.current = null;
  };

  return (
    <div className="h-full rounded-2xl border border-gray-700 bg-gray-800 p-5">
      <div className="heatmap-header">
        <div>
          <h3 className="text-lg font-bold text-white mb-1">Карта активности</h3>
          <div className="text-sm text-gray-400 heatmap-month-label">{monthLabel}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="heatmap-nav-button"
            onClick={goToPreviousMonth}
            aria-label="Предыдущий месяц"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="heatmap-nav-button"
            onClick={goToNextMonth}
            aria-label="Следующий месяц"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="heatmap-container" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <div className="heatmap-weekdays" aria-hidden="true">
          {WEEKDAY_LABELS.map((weekday) => (
            <div key={weekday} className="heatmap-weekday">
              {weekday}
            </div>
          ))}
        </div>

        <div className="heatmap-grid">
          {calendarDays.map((date) => {
            const key = formatDateKey(date);
            const count = countsByDate[key] ?? 0;
            const isCurrentMonth = date.getMonth() === visibleMonth.getMonth();
            const isToday = key === todayKey;
            const intensity = count > 4 ? 4 : count;
            const cellClassName = [
              'heatmap-day',
              isCurrentMonth ? 'heatmap-day--current' : 'heatmap-day--adjacent',
              count === 0 ? 'heatmap-day--empty' : `heatmap-day--scale-${intensity}`,
              isToday ? 'heatmap-day--today' : '',
            ]
              .filter(Boolean)
              .join(' ');

            const title = `${longDateFormatter.format(date)}: ${count} привычек`;

            return (
              <div key={key} className={cellClassName} title={title} aria-label={title}>
                <span className="heatmap-day-number">{date.getDate()}</span>
              </div>
            );
          })}
        </div>

        <div className="heatmap-footer">
          <span className="text-xs text-gray-400">Свайп влево/вправо</span>
          <span className="heatmap-footer-hint">Ориентир: цвет ячейки показывает активность дня</span>
        </div>
      </div>
    </div>
  );
}

