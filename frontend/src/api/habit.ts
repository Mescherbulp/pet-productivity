import { fetchClient } from './client';

export interface Habit {
  id: string;
  title: string;
  points: number;
  created_at: string;
  completed_dates: string[] | null; // Массив дат YYYY-MM-DD
}

export interface HabitHeatmapDatapoint {
  date: string; // YYYY-MM-DD
  count: number;
}


export const getHabits = async (): Promise<Habit[]> => {
  return fetchClient('/habits');
};

export const getHabitHeatmap = async (): Promise<HabitHeatmapDatapoint[]> => {
  return fetchClient('/habits/heatmap');
}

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

export const updateHabit = async (habitId: string, title: string): Promise<void> => {
  return fetchClient(`/habits/${habitId}`, {
    method: 'PUT',
    body: JSON.stringify({ title }),
  });
};

export const deleteHabit = async (habitId: string): Promise<void> => {
  return fetchClient(`/habits/${habitId}`, {
    method: 'DELETE',
  });
};