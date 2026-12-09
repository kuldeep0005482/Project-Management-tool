import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, Search, Plus, Moon, Sun, LogOut, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { Dropdown } from '../ui/Dropdown';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import styles from './Navbar.module.css';

const logo = (
  <svg width="28" height="28" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="navGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style={{ stopColor: '#6366f1', stopOpacity: 1 }} />
        <stop offset="100%" style={{ stopColor: '#8b5cf6', stopOpacity: 1 }} />
      </linearGradient>
    </defs>
    <rect width="32" height="32" rx="6" fill="url(#navGrad)"/>
    <path d="M16 6c-5.5 0-10 4.5-10 10s4.5 10 10 10 10-4.5 10-10-4.5-10-10-10zm0 18c-4.4 0-8-3.6-8-8s3.6-8 8-8 8 3.6 8 8-3.6 8-8 8z" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M16 10v12M10 16h12" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

export const Navbar = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { success } = useToast();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate('/', { state: { search: searchQuery.trim() }, replace: true });
    }
  };

  const handleLogout = () => {
    logout();
    success('Logged out successfully');
    navigate('/auth', { replace: true });
  };

  const userMenuItems = [
    {
      key: 'profile',
      label: 'Profile',
      icon: <User size={18} />,
      onClick: () => navigate('/profile'),
    },
    {
      key: 'logout',
      label: 'Log out',
      icon: <LogOut size={18} />,
      onClick: handleLogout,
      danger: true,
    },
  ];

  return (
    <header className={styles.navbar} role="banner">
      <div className={styles.container}>
        {/* Logo */}
        <Link to="/" className={styles.logo} aria-label="DevHub Home">
          {logo}
          <span className={styles.wordmark}>DevHub</span>
        </Link>

        {/* Desktop Navigation */}
        <nav className={styles.desktopNav} aria-label="Main navigation">
          <form onSubmit={handleSearch} className={styles.searchForm} role="search">
            <Search className={styles.searchIcon} aria-hidden="true" />
            <Input
              type="search"
              placeholder="Search repositories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoComplete="off"
              aria-label="Search repositories"
              fullWidth={false}
              className={styles.searchInput}
            />
          </form>

          <div className={styles.actions}>
            <Button variant="ghost" size="sm" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate('/new')}>
              <Plus size={16} />
              <span>New</span>
            </Button>

            {user ? (
              <Dropdown
                trigger={
                  <button className={styles.avatarTrigger} aria-label="User menu" type="button">
                    <Avatar name={user.username} size="sm" />
                  </button>
                }
                items={userMenuItems}
              />
            ) : (
              <div className={styles.authButtons}>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/auth">Sign in</Link>
                </Button>
                <Button variant="primary" size="sm" asChild>
                  <Link to="/signup">Sign up</Link>
                </Button>
              </div>
            )}
          </div>
        </nav>

        {/* Mobile Menu Button */}
        <button
          className={styles.mobileMenuButton}
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-menu"
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          type="button"
        >
          {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div id="mobile-menu" className={styles.mobileMenu} role="navigation" aria-label="Mobile menu">
          <form onSubmit={handleSearch} className={styles.mobileSearch} role="search">
            <Search className={styles.searchIcon} aria-hidden="true" />
            <Input
              type="search"
              placeholder="Search repositories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoComplete="off"
              aria-label="Search repositories"
            />
          </form>
          <div className={styles.mobileActions}>
            <Button variant="primary" fullWidth onClick={() => { navigate('/new'); setMobileMenuOpen(false); }}>
              <Plus size={16} />
              <span>New repository</span>
            </Button>
            <Button variant="secondary" fullWidth onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </Button>
            {user ? (
              <>
                <Button variant="secondary" fullWidth onClick={() => { navigate('/profile'); setMobileMenuOpen(false); }}>
                  <User size={18} />
                  <span>Profile</span>
                </Button>
                <Button variant="danger" fullWidth onClick={handleLogout}>
                  <LogOut size={18} />
                  <span>Log out</span>
                </Button>
              </>
            ) : (
              <div className={styles.mobileAuth}>
                <Button variant="secondary" fullWidth asChild>
                  <Link to="/auth" onClick={() => setMobileMenuOpen(false)}>Sign in</Link>
                </Button>
                <Button variant="primary" fullWidth asChild>
                  <Link to="/signup" onClick={() => setMobileMenuOpen(false)}>Sign up</Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};