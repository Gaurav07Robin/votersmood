import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="gazette-card"
          style={{
            maxWidth: '600px',
            margin: '60px auto',
            padding: '32px',
            borderTop: '3px solid var(--ink-black)',
            textAlign: 'center'
          }}
        >
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--ink-pewter)', marginBottom: '8px' }}>
            § TYPESETTING INTERRUPTION
          </div>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800, color: 'var(--ink-black)', marginBottom: '10px' }}>
            Unable to Render This Edition Section
          </h2>
          <p style={{ fontFamily: 'var(--font-editorial)', fontSize: '15px', color: 'var(--ink-graphite)', marginBottom: '22px' }}>
            {this.state.error?.message || 'An unexpected error occurred while loading this page.'}
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              className="btn-primary"
            >
              Reload Edition
            </button>
            <button
              type="button"
              onClick={() => { window.location.href = '/'; }}
              className="btn-secondary"
            >
              Front Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
