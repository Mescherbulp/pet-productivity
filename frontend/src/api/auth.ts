import { fetchClient } from './client';

export interface AuthRequest {
  email: string;
  password: string;
}

export const login = async (data: AuthRequest) => {
  return fetchClient('/login', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export const register = async (data: AuthRequest) => {
  return fetchClient('/register', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export const logout = async () => {
  return fetchClient('/logout', {
    method: 'POST',
  });
};

export const checkAuth = async () => {
  return fetchClient('/auth/me', {
    method: 'GET',
  });
};