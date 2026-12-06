import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login, register } from '../api/auth';
import { ApiError } from '../api/client';
import { Lock, Mail, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();
  const { login: setContextLogin } = useAuth();

  const switchMode = (nextIsLogin: boolean) => {
    setIsLogin(nextIsLogin);
    setError('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const normalizedEmail = email.trim().toLowerCase();

    if (!EMAIL_RE.test(normalizedEmail)) {
      setError('Введите корректный email');
      return;
    }
    if (!password) {
      setError('Введите пароль');
      return;
    }
    if (!isLogin) {
      if (password.length < 8) {
        setError('Пароль должен быть не короче 8 символов');
        return;
      }
      if (password !== confirmPassword) {
        setError('Пароли не совпадают');
        return;
      }
    }

    setIsLoading(true);

    try {
      if (isLogin) {
        await login({ email: normalizedEmail, password });
      } else {
        // При регистрации сразу логиним пользователя, чтобы не заставлять вводить пароль дважды
        await register({ email: normalizedEmail, password });
        await login({ email: normalizedEmail, password });
      }

      setContextLogin();
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError('Неверный email или пароль');
        } else if (err.status === 409) {
          setError('Пользователь с таким email уже существует');
        } else if (err.status === 400) {
          setError(err.message || 'Проверьте введённые данные');
        } else {
          setError(err.message || 'Не удалось выполнить запрос');
        }
      } else {
        setError('Не удалось связаться с сервером. Проверьте соединение.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 items-center justify-center">
      <div
        className={`w-full rounded-3xl border p-6 shadow-2xl transition-colors ${
          isLogin
            ? 'border-blue-500/30 bg-gray-800'
            : 'border-emerald-500/30 bg-gradient-to-b from-gray-800 to-emerald-950/30'
        }`}
      >
        {/* Шапка */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className={`mb-3 flex h-12 w-12 items-center justify-center rounded-2xl ${
              isLogin ? 'bg-blue-500/15 text-blue-400' : 'bg-emerald-500/15 text-emerald-400'
            }`}
          >
            {isLogin ? <LogIn size={24} /> : <UserPlus size={24} />}
          </div>
          <h1 className="text-2xl font-bold text-white">
            {isLogin ? 'С возвращением' : 'Создать аккаунт'}
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            {isLogin ? 'Войдите, чтобы продолжить' : 'Начните отслеживать свой прогресс'}
          </p>
        </div>

        {/* Коротко о возможностях — только на регистрации, чтобы экраны отличались */}
        {!isLogin && (
          <div className="mb-5 grid grid-cols-3 gap-2 text-center text-[11px] text-gray-400">
            <div className="rounded-xl border border-gray-700 bg-gray-900/60 px-2 py-2">💰<br />Финансы</div>
            <div className="rounded-xl border border-gray-700 bg-gray-900/60 px-2 py-2">🎯<br />Привычки</div>
            <div className="rounded-xl border border-gray-700 bg-gray-900/60 px-2 py-2">🍅<br />Фокус</div>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-center text-sm text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email */}
          <div>
            <label className="mb-1 block text-sm text-gray-400" htmlFor="email">
              Email
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
                <Mail size={18} />
              </div>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-gray-700 bg-gray-900 py-2 pl-10 pr-3 text-white transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="you@example.com"
              />
            </div>
          </div>

          {/* Пароль */}
          <div>
            <label className="mb-1 block text-sm text-gray-400" htmlFor="password">
              Пароль
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
                <Lock size={18} />
              </div>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isLogin ? undefined : 8}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-gray-700 bg-gray-900 py-2 pl-10 pr-10 text-white transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="••••••••"
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-500 hover:text-white focus:outline-none"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {!isLogin && (
              <p className="mt-1 text-xs text-gray-500">Минимум 8 символов</p>
            )}
          </div>

          {/* Подтверждение пароля — только при регистрации */}
          {!isLogin && (
            <div>
              <label className="mb-1 block text-sm text-gray-400" htmlFor="confirm-password">
                Повторите пароль
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
                  <Lock size={18} />
                </div>
                <input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-gray-700 bg-gray-900 py-2 pl-10 pr-3 text-white transition-colors focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  placeholder="••••••••"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className={`mt-2 w-full rounded-xl py-2.5 font-semibold text-white transition-colors disabled:opacity-50 ${
              isLogin
                ? 'bg-blue-600 hover:bg-blue-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {isLoading ? 'Загрузка...' : isLogin ? 'Войти' : 'Зарегистрироваться'}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-gray-400">
          {isLogin ? 'Нет аккаунта? ' : 'Уже есть аккаунт? '}
          <button
            type="button"
            onClick={() => switchMode(!isLogin)}
            className={`font-medium transition-colors ${
              isLogin ? 'text-blue-400 hover:text-blue-300' : 'text-emerald-400 hover:text-emerald-300'
            }`}
          >
            {isLogin ? 'Создать' : 'Войти'}
          </button>
        </div>
      </div>
    </div>
  );
}
