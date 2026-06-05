import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login, register } from '../api/auth';
import { ApiError } from '../api/client';
import { Lock, Mail, Eye, EyeOff } from 'lucide-react'; // Импортируем красивые иконки
import { useAuth } from '../context/AuthContext';

export default function Auth() {
  // Локальные состояния компонента
  const [isLogin, setIsLogin] = useState(true); // Переключатель: Вход или Регистрация
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false); // Новое состояние для переключения видимости пароля
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false); // Для блокировки кнопки во время запроса
  
  const navigate = useNavigate(); // Хук для программного перехода на другие страницы
  const { login: setContextLogin } = useAuth();

  // Обработчик отправки формы
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // Останавливаем стандартную перезагрузку страницы браузером
    setError('');
    setIsLoading(true);

    try {
      if (isLogin) {
        // Пробуем залогиниться
        await login({ email, password });
      } else {
        // При регистрации сначала создаем пользователя, а потом сразу логиним его (улучшает UX)
        await register({ email, password });
        await login({ email, password });
      }
      
      // Если запросы прошли без ошибок, браузер УЖЕ сохранил HttpOnly куку!
      // Перекидываем пользователя на главную страницу
      setContextLogin();
      navigate('/');
      
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Неизвестная ошибка. Проверьте соединение.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 items-center justify-center">
      <div className="w-full bg-gray-800 rounded-2xl p-6 shadow-xl border border-gray-700">
        
        <h1 className="text-2xl font-bold mb-6 text-center">
          {isLogin ? 'С возвращением' : 'Создать аккаунт'}
        </h1>

        {/* Блок вывода ошибки */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 rounded-lg text-sm mb-4 text-center">
            Неверный логин или пароль
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          
          {/* Поле Email */}
          <div>
            <label className="block text-sm text-gray-400 mb-1" htmlFor="email">Email</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500">
                <Mail size={18} />
              </div>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl py-2 pl-10 pr-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                placeholder="you@example.com"
              />
            </div>
          </div>

          {/* Поле Password */}
          <div>
            <label className="block text-sm text-gray-400 mb-1" htmlFor="password">Пароль</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500">
                <Lock size={18} />
              </div>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 text-white rounded-xl py-2 pl-10 pr-10 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                placeholder="••••••••"
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-500 hover:text-white focus:outline-none"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* Кнопка отправки */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-50 mt-2"
          >
            {isLoading ? 'Загрузка...' : (isLogin ? 'Войти' : 'Зарегистрироваться')}
          </button>
        </form>

        {/* Переключатель Вход/Регистрация */}
        <div className="mt-6 text-center text-sm text-gray-400">
          {isLogin ? 'Нет аккаунта? ' : 'Уже есть аккаунт? '}
          <button 
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setError(''); // Сбрасываем ошибку при переключении
            }}
            className="text-blue-400 hover:text-blue-300 font-medium transition-colors"
          >
            {isLogin ? 'Создать' : 'Войти'}
          </button>
        </div>

      </div>
    </div>
  );
}