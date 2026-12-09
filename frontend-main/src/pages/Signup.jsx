import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, Eye, EyeOff, AlertCircle, CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { validators, validateForm } from '../utils/validators';
import styles from './Signup.module.css';

export const Signup = () => {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const usernameRef = useRef(null);

  useEffect(() => {
    usernameRef.current?.focus();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const validation = validateForm(
      {
        username: validators.username,
        email: validators.email,
        password: validators.password,
      },
      { username, email, password }
    );

    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setLoading(true);

    const result = await signup(username, email, password);
    setLoading(false);

    if (result.success) {
      if (result.needsLogin) {
        setFormSuccess('Account created! Please sign in to continue.');
        // Clear form
        setUsername('');
        setEmail('');
        setPassword('');
        // Redirect to login after a moment
        setTimeout(() => navigate('/auth'), 2000);
      } else {
        navigate('/');
      }
    } else {
      setFormError(result.message);
    }
  };

  const handleUsernameChange = (e) => {
    setUsername(e.target.value);
    if (errors.username) setErrors((prev) => ({ ...prev, username: '' }));
  };

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
    if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
  };

  return (
    <div className={styles.page}>
      <Card className={styles.card} padding="lg">
        <div className={styles.header}>
          <h1 className={styles.title}>Create your account</h1>
          <p className={styles.subtitle}>Join DevHub to manage your repositories</p>
        </div>

        {formError && (
          <div className={styles.formError} role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        {formSuccess && (
          <div className={styles.formSuccess} role="status">
            <CheckCircle size={18} aria-hidden="true" />
            <span>{formSuccess}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <Input
            ref={usernameRef}
            label="Username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={handleUsernameChange}
            error={errors.username}
            placeholder="johndoe"
            fullWidth
            disabled={loading}
            helperText="3-39 characters, alphanumeric and hyphens only"
            leftIcon={<User size={18} />}
          />

          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={handleEmailChange}
            error={errors.email}
            placeholder="you@example.com"
            fullWidth
            disabled={loading}
            leftIcon={<Mail size={18} />}
          />

          <div style={{ position: 'relative' }}>
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={handlePasswordChange}
              error={errors.password}
              placeholder="At least 8 characters"
              fullWidth
              disabled={loading}
              leftIcon={<Lock size={18} />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={styles.toggleButton}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              }
            />
          </div>

          <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
            Create account
          </Button>
        </form>

        <p className={styles.footer}>
          Already have an account? <Link to="/auth" className={styles.link}>Sign in</Link>
        </p>
      </Card>
    </div>
  );
};