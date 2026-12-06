import { fetchClient } from './client';

export interface ExpenseByTag {
  tag: string;
  total: number;
}

export interface AnalyticsSummary {
  income_this_month: number;
  expense_this_month: number;
  total_focused_minutes: number;
  total_habit_points: number;
  expenses_by_tag: ExpenseByTag[];
}

export const getSummary = async (month?: string): Promise<AnalyticsSummary> => {
  const search = new URLSearchParams();
  if (month) {
    search.set('month', month);
  }
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  search.set('tz', timezone);

  return fetchClient(`/analytics/summary?${search.toString()}`);
};