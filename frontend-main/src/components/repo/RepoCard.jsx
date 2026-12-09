import React from 'react';
import { Link } from 'react-router-dom';
import { GitBranch, Calendar } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { timeAgo } from '../../utils/timeAgo';
import styles from './RepoCard.module.css';

export const RepoCard = ({ repo, onClick }) => {
  const isPrivate = repo.visibility === false;
  const ownerName = repo.owner?.username || 'Unknown';

  return (
    <Card className={styles.card} hover onClick={onClick} padding="md">
      <div className={styles.header}>
        <div className={styles.repoInfo}>
          <Link to={`/repo/${repo._id}`} className={styles.repoName} onClick={(e) => e.stopPropagation()}>
            {repo.name}
          </Link>
          <Badge variant={isPrivate ? 'private' : 'public'} size="sm" dot>
            {isPrivate ? 'Private' : 'Public'}
          </Badge>
        </div>
        {repo.owner && (
          <Avatar name={ownerName} size="xs" />
        )}
      </div>

      {repo.description && (
        <p className={styles.description}>{repo.description}</p>
      )}

      <div className={styles.meta}>
        <div className={styles.metaLeft}>
          {repo.owner && (
            <span className={styles.owner}>
              <span className={styles.ownerAvatar}>
                <Avatar name={ownerName} size="xs" />
              </span>
              {ownerName}
            </span>
          )}
          <span className={styles.updated}>
            <Calendar size={14} aria-hidden="true" />
            Updated {timeAgo(repo.updatedAt || repo.createdAt)}
          </span>
        </div>

        <div className={styles.metaRight}>
          {repo.issues && repo.issues.length > 0 && (
            <span className={styles.issueCount}>
              <GitBranch size={14} aria-hidden="true" />
              {repo.issues.length} issue{repo.issues.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
};

// Small avatar for meta section
const Avatar = ({ name, size = 'xs' }) => {
  const sizeStyles = {
    xs: 20,
    sm: 24,
  };
  const gradients = [
    'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
    'linear-gradient(135deg, #ec4899 0%, #f97316 100%)',
    'linear-gradient(135deg, #10b981 0%, #06b6d4 100%)',
    'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
    'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
    'linear-gradient(135deg, #14b8a6 0%, #84cc16 100%)',
  ];
  const getColorFromName = (str) => {
    if (!str) return 0;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return Math.abs(hash);
  };
  const colorIndex = getColorFromName(name) % gradients.length;
  const gradient = gradients[colorIndex];
  const getInitials = (str) => {
    if (!str) return '?';
    const parts = str.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <div
      style={{
        width: sizeStyles[size],
        height: sizeStyles[size],
        borderRadius: '50%',
        background: gradient,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: size === 'xs' ? '0.625rem' : '0.75rem',
        fontWeight: 600,
        color: 'white',
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
};