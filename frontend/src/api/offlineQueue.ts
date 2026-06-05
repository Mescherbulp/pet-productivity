const QUEUE_KEY = 'productivity_offline_tx_queue';

// Структура того, что мы храним до появления сети
export interface OfflineTx {
  id: string; // Временный ID
  text: string; // Сама строка, например "-150 Кофе"
  created_at: string;
}

export const getOfflineQueue = (): OfflineTx[] => {
  const q = localStorage.getItem(QUEUE_KEY);
  return q ? JSON.parse(q) : [];
};

export const addToOfflineQueue = (tx: OfflineTx) => {
  const q = getOfflineQueue();
  q.push(tx);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
};

export const removeFromOfflineQueue = (id: string) => {
  const q = getOfflineQueue();
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q.filter(t => t.id !== id)));
};