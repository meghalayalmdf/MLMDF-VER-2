import React from 'react';
import { formatUserFriendlyError } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatUserFriendlyError(
        error,
        'An unexpected error occurred while loading this page.'
      ),
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF9F5] flex items-center justify-center px-6 py-12">
          <div className="max-w-lg w-full bg-white border border-stone-200 p-8">
            <p className="text-xs tracking-widest uppercase text-stone-500">
              Meghalaya Linguistic Minority Development Forum
            </p>
            <h1 className="mt-3 text-2xl font-serif font-semibold text-stone-900">
              Something interrupted your session
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-stone-600">
              {this.state.message}
            </p>
            <div className="mt-6 pt-6 border-t border-stone-200 flex items-center gap-4">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#14532D] hover:bg-[#0f3f22] transition-colors whitespace-nowrap shrink-0"
              >
                Reload Portal
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
