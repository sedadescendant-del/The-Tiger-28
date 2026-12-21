import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Campaign Application Error:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          friendlyMsg = `${parsed.operationType?.toUpperCase() || 'Operation'} failed on ${parsed.path || 'database'}: ${parsed.error}`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-screen bg-[#052E16] text-emerald-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#07381D] border border-emerald-700/60 rounded-xl p-8 space-y-5 shadow-2xl">
            <div className="flex items-center gap-3 text-amber-300">
              <ShieldAlert className="w-7 h-7 shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">System Protection Triggered</h1>
            </div>
            <p className="text-sm text-emerald-100/80 leading-relaxed break-words">
              {friendlyMsg}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-400 text-[#052E16] font-semibold text-sm hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
