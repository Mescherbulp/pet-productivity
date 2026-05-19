import { fetchClient } from './client';

export interface AnalyticsSummary {
  income_this_month: number;
  expense_this_month: number;
  total_focused_minutes: number;
  total_habit_points: number;
}

export const getSummary = async (): Promise<AnalyticsSummary> => {
  return fetchClient('/api/analytics/summary');
};