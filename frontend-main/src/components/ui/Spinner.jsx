import React from 'react';
import styles from './Spinner.module.css';

export const Spinner = ({ size = 'md', className = '', 'aria-label': ariaLabel = 'Loading' }) => {
  const sizeStyles = {
    sm: styles.sm,
    md: styles.md,
    lg: styles.lg,
  };

  return (
    <span
      className={`${styles.spinner} ${sizeStyles[size]} ${className}`}
      role="status"
      aria-label={ariaLabel}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          className={styles.track}
        />
        <circle
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="31.4 31.4"
          className={styles.indicator}
        />
      </svg>
      <span className={styles.srOnly}>{ariaLabel}</span>
    </span>
  );
};