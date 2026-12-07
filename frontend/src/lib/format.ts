const moneyFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Форматирует сумму как рубли: 120000 -> «120 000 ₽». */
export function formatMoney(amount: number): string {
  return moneyFormatter.format(amount);
}

/** Локальный ключ дня YYYY-MM-DD (без UTC-сдвигов). */
export function toDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Подпись дня для разделителя в чате: «3 ноября» или «3 ноября 2025 г.». */
export function formatDayLabel(date: Date): string {
  const now = new Date();
  const includeYear = date.getFullYear() !== now.getFullYear();

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    ...(includeYear ? { year: 'numeric' } : {}),
  }).format(date);
}
