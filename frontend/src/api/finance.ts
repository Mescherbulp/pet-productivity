import { fetchClient } from './client';

export interface Transaction {
  id: string;
  amount: number;
  description: string;
  tags: string[];
  created_at: string;
}

export const getTransactions = async (): Promise<Transaction[]> => {
  return fetchClient('/api/finance/transactions');
};

export const addTransaction = async (text: string): Promise<Transaction> => {
  return fetchClient('/api/finance/transactions', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
};