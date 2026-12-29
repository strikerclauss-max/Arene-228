import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { commonText } from '../i18n/common';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || commonText.errorState.description,
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erreur capturée par ErrorBoundary:', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-16 max-w-xl border border-[#FB7185]/40 bg-[var(--bg-surface)] p-8 text-[var(--text-primary)]"
        >
          <div className="mb-3 flex items-center gap-2 text-[#FDA4AF]">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h1 className="font-display text-2xl font-bold">{commonText.errorState.title}</h1>
          </div>
          <p className="mb-6 text-sm leading-relaxed text-[var(--text-secondary)]">
            {commonText.errorState.description}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{commonText.errorState.action}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
