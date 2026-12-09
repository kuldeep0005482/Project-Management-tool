import React from 'react';
import styles from './Skeleton.module.css';

export const Skeleton = ({ className = '', width, height, variant = 'rect', ...props }) => {
  const baseStyles = {
    width: width || '100%',
    height: height || '1rem',
  };

  if (variant === 'circle') {
    baseStyles.borderRadius = '50%';
    baseStyles.width = width || height || '1rem';
    baseStyles.height = height || width || '1rem';
  } else if (variant === 'text') {
    baseStyles.height = height || '1rem';
    baseStyles.borderRadius = 'var(--radius-sm)';
  } else {
    baseStyles.borderRadius = 'var(--radius-sm)';
  }

  return (
    <div
      className={`${styles.skeleton} ${className}`}
      style={baseStyles}
      aria-hidden="true"
      {...props}
    />
  );
};

export const SkeletonCard = () => (
  <div className={styles.skeletonCard}>
    <Skeleton variant="rect" height="120px" className={styles.skeletonImage} />
    <div style={{ padding: 'var(--space-4)' }}>
      <Skeleton variant="text" width="60%" height="1.25rem" />
      <Skeleton variant="text" width="100%" height="1rem" style={{ marginTop: 'var(--space-3)' }} />
      <Skeleton variant="text" width="80%" height="1rem" style={{ marginTop: 'var(--space-2)' }} />
      <Skeleton variant="text" width="40%" height="1rem" style={{ marginTop: 'var(--space-4)' }} />
    </div>
  </div>
);

export const SkeletonRepoCard = () => (
  <div className={styles.skeletonRepoCard}>
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Skeleton variant="text" width="70%" height="1.25rem" className={styles.skeletonTitle} />
        <Skeleton variant="text" width="100%" height="1rem" style={{ marginTop: 'var(--space-3)' }} />
        <Skeleton variant="text" width="80%" height="1rem" style={{ marginTop: 'var(--space-2)' }} />
      </div>
      <Skeleton variant="rect" width="80px" height="28px" className={styles.skeletonBadge} />
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginTop: 'var(--space-4)', paddingTop: 'var(--space-4)', borderTop: '1px solid var(--color-border)' }}>
      <Skeleton variant="circle" width="24px" height="24px" />
      <Skeleton variant="text" width="80px" height="0.875rem" />
      <Skeleton variant="text" width="60px" height="0.875rem" />
    </div>
  </div>
);