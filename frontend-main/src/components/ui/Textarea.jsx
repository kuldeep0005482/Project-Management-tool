import React from 'react';
import styles from './Textarea.module.css';

export const Textarea = React.forwardRef(
  ({
    label,
    error,
    helperText,
    id,
    maxLength,
    showCounter = true,
    autoComplete,
    fullWidth = true,
    rows = 4,
    className = '',
    ...props
  }, ref) => {
    const textareaId = id || `textarea-${Math.random().toString(36).substring(2, 9)}`;
    const errorId = error ? `${textareaId}-error` : undefined;
    const helperId = helperText ? `${textareaId}-helper` : undefined;
    const counterId = maxLength && showCounter ? `${textareaId}-counter` : undefined;

    return (
      <div className={`${styles.wrapper} ${fullWidth ? styles.fullWidth : ''} ${className}`}>
        {label && (
          <label htmlFor={textareaId} className={styles.label}>
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          maxLength={maxLength}
          autoComplete={autoComplete}
          className={`${styles.textarea} ${error ? styles.hasError : ''}`}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={`${errorId || ''} ${helperId || ''} ${counterId || ''}`.trim() || undefined}
          {...props}
        />
        {maxLength && showCounter && (
          <div id={counterId} className={`${styles.counter} ${props.value?.length >= maxLength ? styles.counterExceeded : ''}`} aria-live="polite">
            {props.value?.length || 0} / {maxLength}
          </div>
        )}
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

Textarea.displayName = 'Textarea';