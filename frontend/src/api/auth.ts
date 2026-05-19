import { fetchClient } from './client';

export interface AuthRequest {
  email: string;
  password: string;
}

export const login = async (data: AuthRequest) => {
  return fetchClient('/api/login', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export const register = async (data: AuthRequest) => {
  return fetchClient('/api/register', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export const checkAuth = async () => {
  return fetchClient('/api/auth/me', {
    method: 'GET',
  });
};