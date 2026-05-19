// Базовый URL пустой, так как мы используем Vite Proxy (запросы идут на /api/...)
const API_BASE = '/api';

// Типизация для ошибок бэкенда
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Наша обертка над стандартным fetch
export async function fetchClient(endpoint: string, options: RequestInit = {}) {
  const url = `${API_BASE}${endpoint}`;

  const headers = new Headers(options.headers);
  // Если мы отправляем JSON, автоматически добавляем заголовок
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
    // ВАЖНО: это заставит браузер прикреплять куки (наш JWT токен) к каждому запросу!
    credentials: 'include', 
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new ApiError(errorText || 'Something went wrong', response.status);
  }

  // Если это не 204 No Content, пытаемся распарсить JSON
  if (response.status !== 204) {
    const contentType = response.headers.get("content-type");
    if (contentType && contentType.indexOf("application/json") !== -1) {
      return response.json();
    }
  }
  
  return null;
}