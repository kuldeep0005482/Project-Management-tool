export const validators = {
  email: (value) => {
    if (!value) return 'Email is required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address';
    return null;
  },

  username: (value) => {
    if (!value) return 'Username is required';
    if (value.length < 3) return 'Username must be at least 3 characters';
    if (value.length > 39) return 'Username must be at most 39 characters';
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){2,38}$/.test(value)) {
      return 'Username can only contain alphanumeric characters and single hyphens';
    }
    return null;
  },

  password: (value) => {
    if (!value) return 'Password is required';
    if (value.length < 8) return 'Password must be at least 8 characters';
    return null;
  },

  repoName: (value) => {
    if (!value) return 'Repository name is required';
    if (value.length > 100) return 'Repository name must be at most 100 characters';
    if (!/^[a-zA-Z0-9_.-]+$/.test(value)) {
      return 'Repository name can only contain letters, numbers, underscores, hyphens, and periods';
    }
    return null;
  },

  repoDescription: (value) => {
    if (value && value.length > 350) return 'Description must be at most 350 characters';
    return null;
  },

  required: (value) => {
    if (!value || (typeof value === 'string' && !value.trim())) return 'This field is required';
    return null;
  },
};

export function validateForm(fields, values) {
  const errors = {};
  let isValid = true;
  for (const [field, validator] of Object.entries(fields)) {
    const error = validator(values[field]);
    if (error) {
      errors[field] = error;
      isValid = false;
    }
  }
  return { isValid, errors };
}