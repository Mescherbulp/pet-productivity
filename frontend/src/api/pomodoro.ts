import { fetchClient } from './client';

export const finishSession = async (taskDescription: string, durationMinutes: number) => {
  return fetchClient('/pomodoro/finish', {
    method: 'POST',
    body: JSON.stringify({
      task_description: taskDescription,
      duration_minutes: durationMinutes,
    }),
  });
};

export const getTodayStats = async (): Promise<{ total_minutes_today: number, total_sessions_today: number }> => {
  return fetchClient('/pomodoro/today');
};