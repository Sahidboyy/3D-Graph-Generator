import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';
import { PROJECTS_STORAGE_KEY } from '../utils/projects';
import { PROJECT_DEFAULTS_STORAGE_KEY } from '../utils/projectDefaults';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Monolith Studio crashed during render:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetStorageAndReload = () => {
    try {
      window.localStorage.removeItem(PROJECTS_STORAGE_KEY);
      window.localStorage.removeItem(PROJECT_DEFAULTS_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="h-screen w-screen bg-[#09090b] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-zinc-800 bg-[#121215] p-6 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-950/60 border border-red-900/70 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-red-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-white">Studio failed to load</h1>
              <p className="text-xs text-zinc-400 mt-1 break-words">
                {this.state.error.message || 'An unexpected rendering error occurred.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 bg-[#dc2626] hover:bg-red-500 text-white px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reload Studio</span>
            </button>
            <button
              type="button"
              onClick={this.handleResetStorageAndReload}
              className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-700 text-zinc-200 px-3 py-2 rounded-lg text-xs font-medium transition-colors"
            >
              Reset Saved Data
            </button>
          </div>
        </div>
      </div>
    );
  }
}
