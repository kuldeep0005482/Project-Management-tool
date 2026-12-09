import React from 'react';
import { RepoCard } from './RepoCard';
import { SkeletonRepoCard } from '../ui/Skeleton';
import { EmptyState } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import styles from './RepoGrid.module.css';

export const RepoGrid = ({
  repositories,
  loading,
  error,
  onRetry,
  emptyTitle,
  emptyDescription,
  emptyAction,
  emptyActionLabel,
  emptyIllustration = 'repos',
}) => {
  if (loading) {
    return (
      <div className={styles.grid} role="status" aria-label="Loading repositories">
        {[...Array(6)].map((_, i) => (
          <SkeletonRepoCard key={i} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        illustration="default"
        title="Failed to load repositories"
        description={error.message || 'An error occurred while fetching repositories.'}
        action={<Button variant="primary" onClick={onRetry}>Retry</Button>}
        actionLabel="Retry"
      />
    );
  }

  if (!repositories || repositories.length === 0) {
    return (
      <EmptyState
        illustration={emptyIllustration}
        title={emptyTitle || 'No repositories found'}
        description={emptyDescription}
        action={emptyAction}
        actionLabel={emptyActionLabel}
      />
    );
  }

  return (
    <div className={styles.grid} role="list" aria-label="Repositories">
      {repositories.map((repo) => (
        <RepoCard key={repo._id} repo={repo} />
      ))}
    </div>
  );
};