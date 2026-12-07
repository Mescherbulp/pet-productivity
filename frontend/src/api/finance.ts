import { fetchClient } from './client';

export interface Transaction {
  id: string;
  amount: number;
  description: string;
  tags: string[];
  created_at: string;
}

export interface TransactionPage {
  transactions: Transaction[];
  has_more: boolean;
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface GetTransactionsParams {
  limit?: number;
  tag?: string | null;
  before?: string;
  beforeId?: string;
}

const clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export interface DaySummary {
  income: number;
  expense: number;
}

/** Точные суммы за день по всей БД (не только по загруженной странице). */
export const getDaySummary = async (dayKey: string): Promise<DaySummary> => {
  const search = new URLSearchParams();
  search.set('date', dayKey);
  search.set('tz', clientTimezone);
  return fetchClient(`/finance/transactions/day?${search.toString()}`);
};

export const getTransactions = async (params: GetTransactionsParams = {}): Promise<TransactionPage> => {
  const search = new URLSearchParams();
  search.set('limit', String(params.limit ?? 50));

  if (params.tag) {
    search.set('tag', params.tag);
  }
  if (params.before && params.beforeId) {
    search.set('before', params.before);
    search.set('before_id', params.beforeId);
  }

  return fetchClient(`/finance/transactions?${search.toString()}`);
};

export const getTags = async (): Promise<TagCount[]> => {
  return fetchClient('/finance/tags');
};

export const addTransaction = async (text: string): Promise<Transaction> => {
  return fetchClient('/finance/transactions', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
};

export const suggestTags = async (text: string): Promise<string[]> => {
  // Кодируем текст, чтобы корректно передать пробелы и кириллицу в URL
  return fetchClient(`/finance/transactions/suggest?text=${encodeURIComponent(text)}`);
};

export const deleteTransaction = async (id: string): Promise<void> => {
  return fetchClient(`/finance/transactions/${id}`, {
    method: 'DELETE',
  });
};

export const exportTransactionsCsv = async (): Promise<void> => {
  const response = await fetch('/api/finance/transactions/export', {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error('Failed to export transactions');
  }

  const blob = await response.blob();
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = downloadUrl;
  link.download = `finance-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(downloadUrl);
};