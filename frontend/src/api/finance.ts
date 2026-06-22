import { fetchClient } from './client';

export interface Transaction {
  id: string;
  amount: number;
  description: string;
  tags: string[];
  created_at: string;
}

export const getTransactions = async (): Promise<Transaction[]> => {
  return fetchClient('/finance/transactions');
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