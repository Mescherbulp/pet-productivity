import { fetchClient } from './client';

export interface Habit {
  id: string;
  title: string;
  points: number;
  created_at: string;
  completed_dates: string[] | null; // Массив дат YYYY-MM-DD
}

export const getHabits = async (): Promise<Habit[]> => {
  return fetchClient('/habits');
};

export const createHabit = async (title: string, points: number): Promise<Habit> => {
  return fetchClient('/habits', {
    method: 'POST',
    body: JSON.stringify({ title, points }),
  });
};

export const toggleHabit = async (habitId: string, date: string, isCompleted: boolean): Promise<void> => {
  return fetchClient(`/habits/${habitId}/toggle`, {
    method: 'POST',
    body: JSON.stringify({ date, is_completed: isCompleted }),
  });
};