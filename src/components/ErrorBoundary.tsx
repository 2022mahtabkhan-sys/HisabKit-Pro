import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('HisabKit Pro error boundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#080e1b] p-6 text-[#f3f7ff]">
          <div className="w-full max-w-md rounded-2xl border border-[#6e3042] bg-[#141f35] p-6 text-center shadow-2xl">
            <h2 className="text-lg font-bold text-[#ff9cad]">Something went wrong</h2>
            <p className="mt-2 text-sm text-[#a8b8d4]">
              Your saved ledger records remain safe. Reload the app to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-xl bg-[#1599e6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1ca6f7]"
            >
              Reload HisabKit Pro
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
