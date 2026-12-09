import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { reposApi } from '../api/repos';
import { RepoGrid } from '../components/repo/RepoGrid';
import { SuggestedRepos } from '../components/repo/SuggestedRepos';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { Search } from 'lucide-react';
import styles from './Dashboard.module.css';

const SORT_OPTIONS = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'name-asc', label: 'Name A–Z' },
  { value: 'name-desc', label: 'Name Z–A' },
];

const VISIBILITY_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
];

export const Dashboard = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [userRepos, setUserRepos] = useState([]);
  const [allRepos, setAllRepos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('updated');
  const [visibilityFilter, setVisibilityFilter] = useState('all');

  // Get initial search from navigation state
  useEffect(() => {
    if (location.state?.search) {
      setSearchQuery(location.state.search);
    }
  }, [location.state]);

  const debouncedSearch = useDebounce(searchQuery, 250);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [userReposData, allReposData] = await Promise.all([
        reposApi.getByUser(user.id),
        reposApi.getAll(),
      ]);
      setUserRepos(userReposData);
      setAllRepos(allReposData);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filter and sort user repositories
  const filteredRepos = userRepos
    .filter((repo) => {
      if (visibilityFilter === 'public') return repo.visibility === true;
      if (visibilityFilter === 'private') return repo.visibility === false;
      return true;
    })
    .filter((repo) => {
      if (!debouncedSearch) return true;
      const query = debouncedSearch.toLowerCase();
      return (
        repo.name.toLowerCase().includes(query) ||
        repo.description?.toLowerCase().includes(query)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
      if (sortBy === 'name-desc') return b.name.localeCompare(a.name);
      // Recently updated
      return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
    });

  const publicCount = userRepos.filter((r) => r.visibility === true).length;
  const privateCount = userRepos.filter((r) => r.visibility === false).length;

  if (authLoading) {
    return (
      <div className={styles.loading}>
        <div className={styles.skeletonGrid} role="status" aria-label="Loading dashboard">
          {[...Array(6)].map((_, i) => (
            <div key={i} className={styles.skeletonCard} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.dashboard}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.greeting}>
          <h1 className={styles.title}>Welcome back, {user?.username}</h1>
          <p className={styles.subtitle}>Here&apos;s an overview of your repositories</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => navigate('/new')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          New repository
        </Button>
      </header>

      {/* Stats */}
      <div className={styles.stats} role="region" aria-label="Repository statistics">
        <StatCard title="Your repositories" value={userRepos.length} icon={<RepoIcon />} />
        <StatCard title="Public" value={publicCount} icon={<PublicIcon />} variant="public" />
        <StatCard title="Private" value={privateCount} icon={<PrivateIcon />} variant="private" />
      </div>

      {/* Main content */}
      <div className={styles.content}>
        <div className={styles.main}>
          {/* Toolbar */}
          <div className={styles.toolbar}>
            <div className={styles.search}>
              <Search size={18} aria-hidden="true" />
              <Input
                type="search"
                placeholder="Search your repositories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoComplete="off"
                aria-label="Search repositories"
                className={styles.searchInput}
              />
            </div>
            <div className={styles.filters}>
              <Select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                options={SORT_OPTIONS}
                aria-label="Sort repositories"
                className={styles.select}
              />
              <Select
                value={visibilityFilter}
                onChange={(e) => setVisibilityFilter(e.target.value)}
                options={VISIBILITY_OPTIONS}
                aria-label="Filter by visibility"
                className={styles.select}
              />
            </div>
          </div>

          {/* Repositories */}
          <RepoGrid
            repositories={filteredRepos}
            loading={loading}
            error={error}
            onRetry={fetchData}
            emptyTitle="No repositories yet"
            emptyDescription="Create your first repository to get started."
            emptyAction={<Button variant="primary" onClick={() => navigate('/new')}>Create repository</Button>}
            emptyActionLabel="Create repository"
          />
        </div>

        {/* Sidebar */}
        <aside className={styles.sidebar} aria-label="Suggested repositories">
          <SuggestedRepos repositories={allRepos} loading={loading} currentUserId={user?.id} />
          <QuickActions onCreate={() => navigate('/new')} />
        </aside>
      </div>
    </div>
  );
};

const StatCard = ({ title, value, icon, variant = 'default' }) => {
  const variantStyles = {
    default: '',
    public: 'var(--color-success)',
    private: 'var(--color-warning)',
  };
  const color = variantStyles[variant];

  return (
    <div className={styles.statCard}>
      <div className={styles.statIcon} style={{ color, background: `${color}15` }}>
        {icon}
      </div>
      <div className={styles.statInfo}>
        <p className={styles.statValue}>{value}</p>
        <p className={styles.statLabel}>{title}</p>
      </div>
    </div>
  );
};

const RepoIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v18M5 12h14" />
  </svg>
);

const PublicIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 8v8M8 12h8" />
  </svg>
);

const PrivateIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const Select = ({ value, onChange, options, className, ...props }) => (
  <select value={value} onChange={onChange} className={className} {...props}>
    {options.map((opt) => (
      <option key={opt.value} value={opt.value}>{opt.label}</option>
    ))}
  </select>
);

const QuickActions = ({ onCreate }) => (
  <Card className={styles.quickActions} padding="md">
    <h3 className={styles.quickActionsTitle}>Quick actions</h3>
    <Button variant="primary" fullWidth onClick={onCreate}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
      New repository
    </Button>
  </Card>
);