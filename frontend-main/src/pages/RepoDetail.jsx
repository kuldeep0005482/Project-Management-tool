import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Trash2, Edit2, Eye, Lock, FileText, GitBranch } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { reposApi } from '../api/repos';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { validators, validateForm } from '../utils/validators';
import styles from './RepoDetail.module.css';

export const RepoDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const [repo, setRepo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editErrors, setEditErrors] = useState({});

  const isOwner = user && repo?.owner?._id === user.id;

  const fetchRepo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await reposApi.getById(id);
      if (!data) {
        setError({ message: 'Repository not found', status: 404 });
      } else {
        setRepo(data);
        setEditDescription(data.description || '');
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchRepo();
  }, [fetchRepo]);

  const handleSave = async (e) => {
    e.preventDefault();
    setEditErrors({});

    if (!editContent.trim()) {
      setEditErrors({ content: 'File entry is required to save changes' });
      return;
    }

    const validation = validateForm(
      { content: validators.required },
      { content: editContent }
    );

    if (!validation.isValid) {
      setEditErrors(validation.errors);
      return;
    }

    setSaving(true);
    try {
      const updated = await reposApi.update(repo._id, {
        content: editContent.trim(),
        description: editDescription,
      });
      setRepo(updated.repository);
      setShowEdit(false);
      success('Repository updated');
    } catch (err) {
      toastError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisibility = async () => {
    if (!repo) return;
    try {
      const updated = await reposApi.toggleVisibility(repo._id);
      setRepo(updated.repository);
      success(`Repository is now ${updated.repository.visibility ? 'public' : 'private'}`);
    } catch (err) {
      toastError(err.message);
    }
  };

  const handleDelete = async () => {
    if (deleteConfirmName !== repo?.name) return;
    try {
      await reposApi.delete(repo._id);
      success('Repository deleted');
      navigate('/', { replace: true });
    } catch (err) {
      toastError(err.message);
    }
  };

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.skeleton} role="status" aria-label="Loading repository">
          <div className={styles.skeletonHeader} />
          <div className={styles.skeletonContent} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.page}>
        <NotFound
          title="Repository not found"
          description={error.status === 404 ? 'This repository does not exist or has been removed.' : 'Failed to load repository.'}
          onBack={() => navigate('/')}
        />
      </div>
    );
  }

  if (!repo) {
    return (
      <div className={styles.page}>
        <NotFound
          title="Repository not found"
          description="This repository does not exist or has been removed."
          onBack={() => navigate('/')}
        />
      </div>
    );
  }

  const isPrivate = repo.visibility === false;

  return (
    <div className={styles.page}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerMain}>
          <h1 className={styles.repoName}>
            {repo.name}
            <Badge variant={isPrivate ? 'private' : 'public'} size="md" dot>
              {isPrivate ? 'Private' : 'Public'}
            </Badge>
          </h1>
          {repo.owner && (
            <span className={styles.owner}>
              <Avatar name={repo.owner.username} size="sm" />
              <span>{repo.owner.username}</span>
            </span>
          )}
        </div>
        <div className={styles.headerActions}>
          {isOwner && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleToggleVisibility}
                aria-label={isPrivate ? 'Make public' : 'Make private'}
              >
                {isPrivate ? <Lock size={16} /> : <Eye size={16} />}
                <span>{isPrivate ? 'Make public' : 'Make private'}</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setShowEdit(true)}>
                <Edit2 size={16} />
                <span>Edit</span>
              </Button>
              <Button variant="danger" size="sm" onClick={() => setShowDeleteModal(true)}>
                <Trash2 size={16} />
                <span>Delete</span>
              </Button>
            </>
          )}
        </div>
      </header>

      {/* Description */}
      {repo.description && (
        <div className={styles.description}>
          <p>{repo.description}</p>
        </div>
      )}

      {/* Content/Files */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>
            <FileText size={18} aria-hidden="true" />
            Files
          </h2>
          {isOwner && !showEdit && (
            <Button variant="secondary" size="sm" onClick={() => setShowEdit(true)}>
              <Edit2 size={16} />
              <span>Add file entry</span>
            </Button>
          )}
        </div>

        {showEdit ? (
          <EditPanel
            description={editDescription}
            setDescription={setEditDescription}
            content={editContent}
            setContent={setEditContent}
            errors={editErrors}
            onSave={handleSave}
            onCancel={() => { setShowEdit(false); setEditErrors({}); }}
            saving={saving}
            repoName={repo.name}
          />
        ) : (
          <div className={styles.filesList}>
            {repo.content && repo.content.length > 0 ? (
              <ul className={styles.filesListItems} role="list">
                {repo.content.map((item, index) => (
                  <li key={index} className={styles.fileItem}>
                    <FileText size={18} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className={styles.emptyFiles}>
                <FileText size={32} aria-hidden="true" />
                <p>No files yet</p>
                {isOwner && (
                  <Button variant="secondary" size="sm" onClick={() => setShowEdit(true)}>
                    Add file entry
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Issues count only */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>
            <GitBranch size={18} aria-hidden="true" />
            Issues
          </h2>
        </div>
        <div className={styles.issuesCount}>
          {repo.issues && repo.issues.length > 0 ? (
            <span className={styles.issueBadge}>
              {repo.issues.length} open issue{repo.issues.length !== 1 ? 's' : ''}
            </span>
          ) : (
            <p className={styles.noIssues}>No issues</p>
          )}
        </div>
      </section>

      {/* Edit Modal */}
      <Modal
        isOpen={showEdit}
        onClose={() => { setShowEdit(false); setEditErrors({}); }}
        title="Edit repository"
        size="lg"
      >
        <EditPanel
          description={editDescription}
          setDescription={setEditDescription}
          content={editContent}
          setContent={setEditContent}
          errors={editErrors}
          onSave={handleSave}
          onCancel={() => { setShowEdit(false); setEditErrors({}); }}
          saving={saving}
          repoName={repo.name}
        />
      </Modal>

      {/* Delete Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => { setShowDeleteModal(false); setDeleteConfirmName(''); }}
        title="Delete repository"
        size="md"
      >
        <div className={styles.deleteModal}>
          <p className={styles.deleteWarning}>
            This action cannot be undone. This will permanently delete <strong>{repo.name}</strong> and all its content.
          </p>
          <p className={styles.deleteInstruction}>
            To confirm, type the repository name:
          </p>
          <Input
            type="text"
            value={deleteConfirmName}
            onChange={(e) => setDeleteConfirmName(e.target.value)}
            placeholder={repo.name}
            fullWidth
            autoComplete="off"
          />
          <div className={styles.deleteActions}>
            <Button variant="secondary" onClick={() => { setShowDeleteModal(false); setDeleteConfirmName(''); }}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleDelete}
              disabled={deleteConfirmName !== repo.name}
            >
              Delete repository
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

const EditPanel = ({
  description,
  setDescription,
  content,
  setContent,
  errors,
  onSave,
  onCancel,
  saving,
}) => (
  <form onSubmit={onSave} className={styles.editPanel}>
    <Textarea
      label="Description"
      value={description}
      onChange={(e) => setDescription(e.target.value)}
      maxLength={350}
      showCounter
      rows={3}
      placeholder="Repository description"
      fullWidth
    />

    <div className={styles.editDivider} />

    <div className={styles.editContent}>
      <label className={styles.editLabel}>
        Add file entry <span className={styles.required}>*</span>
      </label>
      <Input
        type="text"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        error={errors.content}
        placeholder="e.g., src/components/Button.jsx"
        fullWidth
        autoComplete="off"
      />
      <p className={styles.editHint}>Each save adds a new entry to the file list. The description is also updated.</p>
    </div>

    <div className={styles.editActions}>
      <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" variant="primary" loading={saving}>
        Save changes
      </Button>
    </div>
  </form>
);

const NotFound = ({ title, description, onBack }) => (
  <div className={styles.notFound}>
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="64" height="64" aria-hidden="true" className={styles.notFoundIcon}>
      <rect width="64" height="64" rx="12" fill="var(--color-surface-2)"/>
      <path d="M16 20h32v24H16z" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 28h32" stroke="var(--color-border-strong)" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="32" cy="44" r="4" fill="var(--color-danger)"/>
    </svg>
    <h2 className={styles.notFoundTitle}>{title}</h2>
    <p className={styles.notFoundDesc}>{description}</p>
    <Button variant="primary" onClick={onBack}>Go back</Button>
  </div>
);

const Avatar = ({ name, size = 'sm' }) => {
  const sizeStyles = {
    xs: 20,
    sm: 24,
    md: 32,
    lg: 40,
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
        fontSize: size === 'xs' ? '0.625rem' : size === 'sm' ? '0.75rem' : '0.875rem',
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