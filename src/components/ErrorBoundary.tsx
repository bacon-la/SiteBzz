import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error
        ? error.message || error.toString()
        : String(error || 'Unexpected runtime error');
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('SiteBzz runtime error:', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#0f172a] p-6 text-[#f8fafc]">
          <div className="w-full max-w-md rounded-2xl border border-[#334155] bg-[#1e293b] p-6 shadow-xl">
            <h1 className="text-lg font-bold text-[#f8fafc]">
              SiteBzz encountered an error
            </h1>
            <p className="mt-2 text-sm text-[#94a3b8]">
              Something went wrong while rendering the page. Your saved local data was not deleted.
            </p>
            <pre className="mt-3 max-h-40 overflow-auto rounded-lg border border-[#334155] bg-[#0f172a] p-3 font-mono text-xs text-rose-300 whitespace-pre-wrap break-words">
              {this.state.errorMessage}
            </pre>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-[44px] flex-1 rounded-xl bg-[#36784a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d]"
              >
                Reload SiteBzz
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
