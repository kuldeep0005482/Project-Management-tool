import React from 'react';
import styles from './Button.module.css';

const variantStyles = {
  primary: styles.primary,
  secondary: styles.secondary,
  ghost: styles.ghost,
  danger: styles.danger,
};

const sizeStyles = {
  sm: styles.sm,
  md: styles.md,
  lg: styles.lg,
};

export const Button = React.forwardRef(
  ({
    children,
    variant = 'primary',
    size = 'md',
    disabled = false,
    loading = false,
    fullWidth = false,
    type = 'button',
    onClick,
    'aria-label': ariaLabel,
    ...props
  }, ref) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        className={`${styles.button} ${variantStyles[variant]} ${sizeStyles[size]} ${fullWidth ? styles.fullWidth : ''} ${isDisabled ? styles.disabled : ''}`}
        disabled={isDisabled}
        onClick={onClick}
        aria-label={ariaLabel}
        aria-disabled={isDisabled}
        aria-busy={loading}
        {...props}
      >
        {loading && <span className={styles.spinner} aria-hidden="true" />}
        <span className={loading ? styles.hidden : ''}>{children}</span>
      </button>
    );
  }
);

Button.displayName = 'Button';