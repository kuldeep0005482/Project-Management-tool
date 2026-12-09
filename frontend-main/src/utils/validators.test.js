import { describe, it, expect } from 'vitest';
import { validators, validateForm } from './validators';

describe('validators', () => {
  describe('email', () => {
    it('returns error for empty value', () => {
      expect(validators.email('')).toBe('Email is required');
      expect(validators.email(null)).toBe('Email is required');
      expect(validators.email(undefined)).toBe('Email is required');
    });

    it('returns error for invalid format', () => {
      expect(validators.email('invalid')).toBe('Enter a valid email address');
      expect(validators.email('test@')).toBe('Enter a valid email address');
      expect(validators.email('@example.com')).toBe('Enter a valid email address');
    });

    it('returns null for valid email', () => {
      expect(validators.email('test@example.com')).toBeNull();
      expect(validators.email('user.name@domain.org')).toBeNull();
    });
  });

  describe('username', () => {
    it('returns error for empty value', () => {
      expect(validators.username('')).toBe('Username is required');
    });

    it('returns error for too short', () => {
      expect(validators.username('ab')).toBe('Username must be at least 3 characters');
    });

    it('returns error for too long', () => {
      expect(validators.username('a'.repeat(40))).toBe('Username must be at most 39 characters');
    });

    it('returns error for invalid characters', () => {
      expect(validators.username('user name')).toBe('Username can only contain alphanumeric characters and single hyphens');
      expect(validators.username('user@name')).toBe('Username can only contain alphanumeric characters and single hyphens');
    });

    it('returns null for valid username', () => {
      expect(validators.username('johndoe')).toBeNull();
      expect(validators.username('john-doe')).toBeNull();
      expect(validators.username('john123')).toBeNull();
    });
  });

  describe('password', () => {
    it('returns error for empty value', () => {
      expect(validators.password('')).toBe('Password is required');
    });

    it('returns error for too short', () => {
      expect(validators.password('1234567')).toBe('Password must be at least 8 characters');
    });

    it('returns null for valid password', () => {
      expect(validators.password('password123')).toBeNull();
    });
  });

  describe('repoName', () => {
    it('returns error for empty value', () => {
      expect(validators.repoName('')).toBe('Repository name is required');
    });

    it('returns error for too long', () => {
      expect(validators.repoName('a'.repeat(101))).toBe('Repository name must be at most 100 characters');
    });

    it('returns error for invalid characters', () => {
      expect(validators.repoName('my repo')).toBe('Repository name can only contain letters, numbers, underscores, hyphens, and periods');
      expect(validators.repoName('my@repo')).toBe('Repository name can only contain letters, numbers, underscores, hyphens, and periods');
    });

    it('returns null for valid name', () => {
      expect(validators.repoName('my-repo')).toBeNull();
      expect(validators.repoName('my_repo')).toBeNull();
      expect(validators.repoName('my.repo')).toBeNull();
      expect(validators.repoName('MyRepo123')).toBeNull();
    });
  });

  describe('repoDescription', () => {
    it('returns error for too long', () => {
      expect(validators.repoDescription('a'.repeat(351))).toBe('Description must be at most 350 characters');
    });

    it('returns null for valid description', () => {
      expect(validators.repoDescription('')).toBeNull();
      expect(validators.repoDescription('A short description')).toBeNull();
      expect(validators.repoDescription('a'.repeat(350))).toBeNull();
    });
  });

  describe('required', () => {
    it('returns error for empty string', () => {
      expect(validators.required('')).toBe('This field is required');
    });

    it('returns error for whitespace only', () => {
      expect(validators.required('   ')).toBe('This field is required');
    });

    it('returns null for non-empty', () => {
      expect(validators.required('value')).toBeNull();
    });
  });
});

describe('validateForm', () => {
  it('returns valid for all valid fields', () => {
    const { isValid, errors } = validateForm(
      { email: validators.email, name: validators.required },
      { email: 'test@example.com', name: 'John' }
    );
    expect(isValid).toBe(true);
    expect(errors).toEqual({});
  });

  it('returns invalid with errors for invalid fields', () => {
    const { isValid, errors } = validateForm(
      { email: validators.email, name: validators.required },
      { email: 'invalid', name: '' }
    );
    expect(isValid).toBe(false);
    expect(errors.email).toBe('Enter a valid email address');
    expect(errors.name).toBe('This field is required');
  });
});