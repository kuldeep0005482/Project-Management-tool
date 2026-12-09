import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { reposApi } from '../api/repos';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Card } from '../components/ui/Card';
import { validators, validateForm } from '../utils/validators';
import styles from './CreateRepo.module.css';

export const CreateRepo = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState(true); // true = public
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const nameRef = useRef(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const validation = validateForm(
      {
        name: validators.repoName,
        description: validators.repoDescription,
      },
      { name, description }
    );

    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setLoading(true);

    try {
      const result = await reposApi.create({
        owner: user.id,
        name: name.trim(),
        description: description.trim(),
        visibility,
      });
      navigate(`/repo/${result.repositoryID}`, { replace: true });
    } catch (err) {
      setFormError(err.message);
      // Handle duplicate name error
      if (err.message?.toLowerCase().includes('duplicate') || err.message?.toLowerCase().includes('already exists') || err.status === 409) {
        setErrors((prev) => ({ ...prev, name: 'A repository with this name already exists' }));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleNameChange = (e) => {
    setName(e.target.value);
    if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
  };

  const handleDescriptionChange = (e) => {
    setDescription(e.target.value);
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Create a new repository</h1>
        <p className={styles.subtitle}>Start a new project or import existing code</p>
      </div>

      <Card className={styles.card} padding="lg">
        {formError && (
          <div className={styles.formError} role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <Input
            ref={nameRef}
            label="Repository name"
            type="text"
            autoComplete="off"
            value={name}
            onChange={handleNameChange}
            error={errors.name}
            placeholder="my-awesome-project"
            fullWidth
            disabled={loading}
            helperText="1-100 characters, letters, numbers, underscores, hyphens, and periods only"
          />

          <Textarea
            label="Description (optional)"
            value={description}
            onChange={handleDescriptionChange}
            maxLength={350}
            showCounter
            rows={4}
            placeholder="A short description of your repository"
            fullWidth
            disabled={loading}
          />

          <fieldset className={styles.visibilityFieldset} disabled={loading}>
            <legend className={styles.visibilityLegend}>Visibility</legend>
            <div className={styles.visibilityOptions}>
              <label className={`${styles.visibilityOption} ${visibility ? styles.active : ''}`}>
                <input
                  type="radio"
                  name="visibility"
                  value="true"
                  checked={visibility}
                  onChange={() => setVisibility(true)}
                  disabled={loading}
                  className={styles.visibilityRadio}
                />
                <div className={styles.optionContent}>
                  <div className={styles.optionIcon}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 8v8M8 12h8" />
                    </svg>
                  </div>
                  <div className={styles.optionText}>
                    <span className={styles.optionTitle}>Public</span>
                    <span className={styles.optionDesc}>Anyone can see this repository</span>
                  </div>
                </div>
              </label>
              <label className={`${styles.visibilityOption} ${!visibility ? styles.active : ''}`}>
                <input
                  type="radio"
                  name="visibility"
                  value="false"
                  checked={!visibility}
                  onChange={() => setVisibility(false)}
                  disabled={loading}
                  className={styles.visibilityRadio}
                />
                <div className={styles.optionContent}>
                  <div className={styles.optionIcon}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </div>
                  <div className={styles.optionText}>
                    <span className={styles.optionTitle}>Private</span>
                    <span className={styles.optionDesc}>Only you can see this repository</span>
                  </div>
                </div>
              </label>
            </div>
          </fieldset>

          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={() => navigate(-1)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={loading}>
              Create repository
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};