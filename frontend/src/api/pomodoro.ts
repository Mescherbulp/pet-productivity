import { fetchClient } from './client';

export interface TodayStats {
  total_minutes_today: number;
}

export async function getTodayStats(): Promise<TodayStats> {
  return fetchClient('/api/pomodoro/today');
}

export async function finishSession(task_description: string, duration_minutes: number) {
  return fetchClient('/api/pomodoro/finish', {
    method: 'POST',
    body: JSON.stringify({ task_description, duration_minutes }),
  });
}
