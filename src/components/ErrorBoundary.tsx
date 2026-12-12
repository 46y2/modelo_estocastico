import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('46 & 2 ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
            background: 'var(--bg-obsidian, #091015)',
            color: 'var(--text-white, #F4F6F8)',
          }}
        >
          <div
            className="hud-panel"
            style={{ maxWidth: '520px', width: '100%', padding: '2rem' }}
          >
            <div
              className="font-mono-tech"
              style={{
                fontSize: '0.72rem',
                color: 'var(--coral, #FF4B3E)',
                letterSpacing: '0.12em',
                marginBottom: '0.6rem',
              }}
            >
              46 &amp; 2 // PROTECCIÓN DE SESIÓN
            </div>
            <h2
              className="font-display"
              style={{ fontSize: '1.8rem', lineHeight: 1.05, marginBottom: '0.75rem' }}
            >
              SE PRODUJO UN ERROR EN LA SESIÓN
            </h2>
            <p
              style={{
                fontSize: '0.86rem',
                color: 'var(--text-silver, #A3B8C4)',
                marginBottom: '1.25rem',
                wordBreak: 'break-word',
              }}
            >
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => window.location.reload()}
            >
              Recargar Plataforma
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
