import React from 'react';
import styles from './Avatar.module.css';

export const Avatar = ({ src, alt, name, size = 'md', className = '' }) => {
  const sizeStyles = {
    xs: styles.xs,
    sm: styles.sm,
    md: styles.md,
    lg: styles.lg,
    xl: styles.xl,
  };

  const getInitials = (str) => {
    if (!str) return '?';
    const parts = str.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const getColorFromName = (str) => {
    if (!str) return 0;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return Math.abs(hash);
  };

  const gradients = [
    'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
    'linear-gradient(135deg, #ec4899 0%, #f97316 100%)',
    'linear-gradient(135deg, #10b981 0%, #06b6d4 100%)',
    'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
    'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
    'linear-gradient(135deg, #14b8a6 0%, #84cc16 100%)',
  ];

  const colorIndex = getColorFromName(name || alt || '') % gradients.length;
  const gradient = gradients[colorIndex];

  if (src) {
    return (
      <img
        src={src}
        alt={alt || name || 'Avatar'}
        className={`${styles.avatar} ${sizeStyles[size]} ${className}`}
        loading="lazy"
      />
    );
  }

  return (
    <div
      className={`${styles.avatar} ${sizeStyles[size]} ${className}`}
      style={{ background: gradient }}
      aria-label={name || alt || 'User avatar'}
    >
      {name && <span className={styles.initials}>{getInitials(name)}</span>}
    </div>
  );
};