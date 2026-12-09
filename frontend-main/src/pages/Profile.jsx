import React, { useState } from 'react';
import { Mail, Calendar, Users, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { ActivityHeatMap } from '../components/profile/ActivityHeatMap';
import { timeAgo } from '../utils/timeAgo';
import styles from './Profile.module.css';

const TAB_KEYS = ['overview', 'repositories'];

export const Profile = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');

  const handleTabKeyDown = (e, index) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (index + 1) % TAB_KEYS.length;
      setActiveTab(TAB_KEYS[next]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (index - 1 + TAB_KEYS.length) % TAB_KEYS.length;
      setActiveTab(TAB_KEYS[prev]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab(TAB_KEYS[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = TAB_KEYS.length - 1;
      setActiveTab(TAB_KEYS[last]);
    }
  };

  if (!user) return null;

  const joinedDate = user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'Unknown';

  return (
    <div className={styles.page}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.avatarSection}>
          <Avatar name={user.username} size="xl" />
        </div>
        <div className={styles.info}>
          <h1 className={styles.username}>{user.username}</h1>
          <p className={styles.email}>
            <Mail size={16} aria-hidden="true" />
            {user.email}
          </p>
          <p className={styles.joined}>
            <Calendar size={16} aria-hidden="true" />
            Joined {joinedDate}
          </p>
        </div>
        <div className={styles.stats}>
          <StatItem icon={<Users size={20} />} value={user.repositories?.length || 0} label="Repositories" />
          <StatItem icon={<Users size={20} />} value={user.followedUsers?.length || 0} label="Following" />
          <StatItem icon={<Star size={20} />} value={user.starRepos?.length || 0} label="Stars" />
        </div>
      </header>

      {/* Tabs */}
      <nav className={styles.tabs} aria-label="Profile sections" role="tablist">
        {TAB_KEYS.map((tab, index) => (
          <button
            key={tab}
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`panel-${tab}`}
            id={`tab-${tab}`}
            tabIndex={activeTab === tab ? 0 : -1}
            className={`${styles.tab} ${activeTab === tab ? styles.active : ''}`}
            onClick={() => { setActiveTab(tab); }}
            onKeyDown={(e) => handleTabKeyDown(e, index)}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </nav>

      {/* Tab Panels */}
      <div className={styles.tabPanels}>
        <div role="tabpanel" id="panel-overview" aria-labelledby="tab-overview" hidden={activeTab !== 'overview'} className={styles.panel}>
          <ActivityHeatMap />
        </div>
        <div role="tabpanel" id="panel-repositories" aria-labelledby="tab-repositories" hidden={activeTab !== 'repositories'} className={styles.panel}>
          <RepositoriesTab user={user} />
        </div>
      </div>
    </div>
  );
};

const StatItem = ({ icon, value, label }) => (
  <div className={styles.statItem}>
    <div className={styles.statIcon}>{icon}</div>
    <div className={styles.statValue}>{value}</div>
    <div className={styles.statLabel}>{label}</div>
  </div>
);

const RepositoriesTab = ({ user }) => {
  const repos = user.repositories || [];

  if (repos.length === 0) {
    return (
      <div className={styles.emptyRepos}>
        <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="64" height="64" aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="var(--color-surface-2)"/>
          <path d="M12 18h40v28H12z" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M12 26h40" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round"/>
        </svg>
        <h3>No repositories yet</h3>
        <p>Create your first repository to get started.</p>
        <Button variant="primary" size="sm" onClick={() => window.location.href = '/new'}>
          Create repository
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.reposList}>
      {repos.map((repo) => (
        <RepoListItem key={repo._id} repo={repo} />
      ))}
    </div>
  );
};

const RepoListItem = ({ repo }) => {
  const isPrivate = repo.visibility === false;

  return (
    <div className={styles.repoItem}>
      <div className={styles.repoMain}>
        <span className={styles.repoName} style={{ fontFamily: 'JetBrains Mono, monospace' }}>
          {repo.name}
        </span>
        <Badge variant={isPrivate ? 'private' : 'public'} size="sm">
          {isPrivate ? 'Private' : 'Public'}
        </Badge>
      </div>
      <div className={styles.repoMeta}>
        {repo.description && <p className={styles.repoDesc}>{repo.description}</p>}
        <div className={styles.repoStats}>
          <span className={styles.repoStat}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 6v6l4 2" />
            </svg>
            {timeAgo(repo.updatedAt || repo.createdAt)}
          </span>
        </div>
      </div>
    </div>
  );
};