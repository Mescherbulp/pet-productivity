import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast'; 
import { AuthProvider, useAuth } from './context/AuthContext';
import Auth from './pages/Auth';
import Finance from './pages/Finance';
import Pomodoro from './pages/Pomodoro';
import Layout from './components/Layout';
import Habits from './pages/Habits';
import Analytics from './pages/Analytics';
import Budgets from './pages/Budgets';

// Компонент-обертка для защиты приватных роутов
function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <div className="min-h-screen bg-gray-900 flex items-center justify-center text-white">Загрузка...</div>;
  }

  return isAuthenticated ? <>{children}</> : <Navigate to="/auth" replace />;
}

function AppRoutes() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <div className="min-h-screen bg-gray-900 flex items-center justify-center text-white">Загрузка...</div>;
  }

  return (
    <Routes>
      {/* Если юзер уже залогинен и случайно зашел на /auth, кидаем его на главную */}
      <Route path="/auth" element={
        isAuthenticated ? <Navigate to="/" replace /> :
        <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
          <main className="flex-1 flex max-w-md w-full mx-auto p-4">
            <Auth />
          </main>
        </div>
      } />

      {/* Защищенные страницы */}
      <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route path="/" element={<Finance />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/habits" element={<Habits />} />
        <Route path="/pomodoro" element={<Pomodoro />} />
        <Route path="/budgets" element={<Budgets />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// Оборачиваем роутер в наш AuthProvider
export default function App() {
  return (
    <AuthProvider>
      <Toaster position="top-center" toastOptions={{
        style: { background: '#374151', color: '#fff', borderRadius: '12px' }
      }} />
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}