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

export const getSummary = async (): Promise<AnalyticsSummary> => {
  return fetchClient('/analytics/summary');
};