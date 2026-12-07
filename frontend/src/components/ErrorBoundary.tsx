import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Ловит ошибки рендера, чтобы вместо белого экрана показать понятное сообщение. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-900 px-6 text-center text-gray-100">
        <h1 className="text-xl font-bold">Что-то пошло не так</h1>
        <p className="max-w-sm text-sm text-gray-400">
          Интерфейс столкнулся с неожиданной ошибкой. Попробуйте перезагрузить страницу.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-400"
        >
          <RefreshCw size={16} /> Перезагрузить
        </button>
      </div>
    );
  }
}
