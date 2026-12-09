import React from 'react';
import styles from './Badge.module.css';

const variantStyles = {
  default: styles.default,
  public: styles.public,
  private: styles.private,
  success: styles.success,
  danger: styles.danger,
  warning: styles.warning,
};

export const Badge = ({ children, variant = 'default', size = 'md', dot = false }) => {
  return (
    <span
      className={`${styles.badge} ${variantStyles[variant]} ${styles[size]} ${dot ? styles.withDot : ''}`}
      role="status"
      aria-label={typeof children === 'string' ? children : undefined}
    >
      {dot && <span className={styles.dot} aria-hidden="true" />}
      {children}
    </span>
  );
};