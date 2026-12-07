import { fetchClient } from './client';

export interface Budget {
  id: string;
  tag: string;
  monthly_limit: number;
  spent: number;
  created_at: string;
}

const clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export const getBudgets = async (): Promise<Budget[]> => {
  const search = new URLSearchParams();
  search.set('tz', clientTimezone);
  return fetchClient(`/finance/budgets?${search.toString()}`);
};

export const setBudget = async (tag: string, monthlyLimit: number): Promise<Budget> => {
  return fetchClient('/finance/budgets', {
    method: 'PUT',
    body: JSON.stringify({ tag, monthly_limit: monthlyLimit }),
  });
};

export const deleteBudget = async (id: string): Promise<void> => {
  return fetchClient(`/finance/budgets/${id}`, { method: 'DELETE' });
};
