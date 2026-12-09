import React from 'react';
import { Card } from './Card';
import styles from './EmptyState.module.css';

const illustrations = {
  default: (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="64" height="64" aria-hidden="true">
      <rect width="64" height="64" rx="12" fill="var(--color-surface-2)"/>
      <path d="M16 20h32v24H16z" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 28h32" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="32" cy="44" r="4" fill="var(--color-text-subtle)"/>
    </svg>
  ),
  repos: (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="64" height="64" aria-hidden="true">
      <rect width="64" height="64" rx="12" fill="var(--color-surface-2)"/>
      <path d="M12 18h40v28H12z" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 26h40" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="32" cy="42" r="6" stroke="var(--color-primary)" strokeWidth="2" fill="none"/>
      <path d="M32 38v8M28 42h8" stroke="var(--color-primary)" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),
  profile: (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="64" height="64" aria-hidden="true">
      <rect width="64" height="64" rx="12" fill="var(--color-surface-2)"/>
      <circle cx="32" cy="24" r="8" stroke="var(--color-border-strong)" strokeWidth="2"/>
      <path d="M8 52c0-12 10-20 24-20s24 8 24 20" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),
  search: (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="64" height="64" aria-hidden="true">
      <rect width="64" height="64" rx="12" fill="var(--color-surface-2)"/>
      <circle cx="26" cy="26" r="10" stroke="var(--color-border-strong)" strokeWidth="2"/>
      <path d="M38 38l14 14" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),
  auth: (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="64" height="64" aria-hidden="true">
      <rect width="64" height="64" rx="12" fill="var(--color-surface-2)"/>
      <path d="M20 44V28a4 4 0 0 1 4-4h20a4 4 0 0 1 4 4v16" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="32" cy="22" r="6" stroke="var(--color-primary)" strokeWidth="2" fill="none"/>
    </svg>
  ),
};

export const EmptyState = ({
  illustration = 'default',
  title,
  description,
  action,
  actionLabel,
  className = '',
}) => {
  return (
    <Card className={`${styles.emptyState} ${className}`} padding="lg">
      <div className={styles.content}>
        <div className={styles.illustration} aria-hidden="true">
          {illustrations[illustration] || illustrations.default}
        </div>
        {title && <h3 className={styles.title}>{title}</h3>}
        {description && <p className={styles.description}>{description}</p>}
        {action && actionLabel && (
          <div className={styles.action}>
            {action}
          </div>
        )}
      </div>
    </Card>
  );
};