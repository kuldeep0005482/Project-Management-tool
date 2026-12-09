import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/auth';
import { usersApi } from '../api/users';

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const clearError = useCallback(() => setError(null), []);

  const login = useCallback(async (email, password) => {
    setError(null);
    try {
      const { token, userId } = await authApi.login({ email, password });
      authApi.setAuth(token, userId);
      const profile = await usersApi.getProfile(userId);
      setUser({
        id: userId,
        username: profile.username,
        email: profile.email,
        createdAt: profile.createdAt,
        repositories: profile.repositories || [],
        followedUsers: profile.followedUsers || [],
        starRepos: profile.starRepos || [],
      });
      return { success: true };
    } catch (err) {
      setError(err.message || 'Login failed');
      return { success: false, message: err.message };
    }
  }, []);

  const signup = useCallback(async (username, email, password) => {
    setError(null);
    try {
      const { token, userId } = await authApi.signup({ username, email, password });
      // Backend bug: userId may be undefined
      if (!userId || !/^[a-f0-9]{24}$/.test(userId)) {
        // Signup succeeded but no valid userId - redirect to login
        authApi.clearAuth();
        return { success: true, needsLogin: true };
      }
      authApi.setAuth(token, userId);
      const profile = await usersApi.getProfile(userId);
      setUser({
        id: userId,
        username: profile.username,
        email: profile.email,
        createdAt: profile.createdAt,
        repositories: profile.repositories || [],
        followedUsers: profile.followedUsers || [],
        starRepos: profile.starRepos || [],
      });
      return { success: true };
    } catch (err) {
      setError(err.message || 'Signup failed');
      return { success: false, message: err.message };
    }
  }, []);

  const logout = useCallback(() => {
    authApi.clearAuth();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const userId = authApi.getStoredUserId();
    if (!userId) {
      setLoading(false);
      return;
    }
    try {
      const profile = await usersApi.getProfile(userId);
      setUser({
        id: userId,
        username: profile.username,
        email: profile.email,
        createdAt: profile.createdAt,
        repositories: profile.repositories || [],
        followedUsers: profile.followedUsers || [],
        starRepos: profile.starRepos || [],
      });
    } catch (err) {
      // Token may be expired
      authApi.clearAuth();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initialize auth on mount
  useEffect(() => {
    const handleAuthExpired = () => {
      logout();
      // Toast will be shown by the component that catches this
    };
    window.addEventListener('auth:expired', handleAuthExpired);
    refreshUser();
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, [logout, refreshUser]);

  const value = {
    user,
    loading,
    error,
    clearError,
    login,
    signup,
    logout,
    refreshUser,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};