import React from 'react';
import { Button } from '../ui/Button';
import styles from './ErrorBoundary.module.css';

export class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className={styles.fallback}>
          <div className={styles.content}>
            <svg className={styles.icon} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <rect width="64" height="64" rx="12" fill="var(--color-danger-light)"/>
              <path d="M32 18v16M32 42v2" stroke="var(--color-danger)" strokeWidth="3" strokeLinecap="round"/>
            </svg>
            <h2 className={styles.title}>Something went wrong</h2>
            <p className={styles.message}>
              We encountered an unexpected error. Please try reloading the page.
            </p>
            <Button variant="primary" onClick={this.handleReload} size="lg">
              Reload Page
            </Button>
            {import.meta.env.MODE === 'development' && this.state.error && (
              <details className={styles.details}>
                <summary>Error details (development)</summary>
                <pre>{this.state.error.toString()}</pre>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}