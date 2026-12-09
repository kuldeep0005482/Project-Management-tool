import React from 'react';
import styles from './Input.module.css';

export const Input = React.forwardRef(
  ({
    label,
    error,
    helperText,
    id,
    type = 'text',
    autoComplete,
    fullWidth = true,
    leftIcon,
    rightIcon,
    className = '',
    ...props
  }, ref) => {
    const inputId = id || `input-${Math.random().toString(36).substring(2, 9)}`;
    const errorId = error ? `${inputId}-error` : undefined;
    const helperId = helperText ? `${inputId}-helper` : undefined;

    return (
      <div className={`${styles.wrapper} ${fullWidth ? styles.fullWidth : ''} ${className}`}>
        {label && (
          <label htmlFor={inputId} className={styles.label}>
            {label}
          </label>
        )}
        <div className={styles.inputWrapper}>
          {leftIcon && <span className={styles.icon} aria-hidden="true">{leftIcon}</span>}
          <input
            ref={ref}
            id={inputId}
            type={type}
            autoComplete={autoComplete}
            className={`${styles.input} ${error ? styles.hasError : ''}`}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={errorId || helperId}
            {...props}
          />
          {rightIcon && <span className={styles.icon} aria-hidden="true">{rightIcon}</span>}
        </div>
        {error && (
          <p id={errorId} className={styles.error} role="alert">
            {error}
          </p>
        )}
        {helperText && !error && (
          <p id={helperId} className={styles.helperText}>
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';