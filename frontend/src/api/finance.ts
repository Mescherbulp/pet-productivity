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

export const deleteTransaction = async (id: string): Promise<void> => {
  return fetchClient(`/finance/transactions/${id}`, {
    method: 'DELETE',
  });
};