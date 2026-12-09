import React from 'react';
import { RepoCard } from './RepoCard';
import { SkeletonRepoCard } from '../ui/Skeleton';
import { EmptyState } from '../ui/EmptyState';
import { Card } from '../ui/Card';
import styles from './SuggestedRepos.module.css';

export const SuggestedRepos = ({ repositories, loading, currentUserId }) => {
  // Filter out user's own repos
  const filtered = repositories.filter((repo) => repo.owner?._id !== currentUserId).slice(0, 5);

  if (loading) {
    return (
      <Card className={styles.card} padding="none">
        <div className={styles.header}>
          <h3 className={styles.title}>Suggested repositories</h3>
        </div>
        <div className={styles.list}>
          {[...Array(3)].map((_, i) => (
            <SkeletonRepoCard key={i} />
          ))}
        </div>
      </Card>
    );
  }

  if (!filtered.length) {
    return (
      <Card className={styles.card} padding="none">
        <div className={styles.header}>
          <h3 className={styles.title}>Suggested repositories</h3>
        </div>
        <div className={styles.list}>
          <EmptyState
            illustration="search"
            title="No suggested repositories"
            description="Explore public repositories to discover projects from other developers."
          />
        </div>
      </Card>
    );
  }

  return (
    <Card className={styles.card} padding="none">
      <div className={styles.header}>
        <h3 className={styles.title}>Suggested repositories</h3>
      </div>
      <div className={styles.list}>
        {filtered.map((repo) => (
          <RepoCard key={repo._id} repo={repo} />
        ))}
      </div>
    </Card>
  );
};