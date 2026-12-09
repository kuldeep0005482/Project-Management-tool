import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { Login } from './Login';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider } from '../context/ThemeContext';

// Mock the auth API
vi.mock('../api/auth', () => ({
  authApi: {
    login: vi.fn(),
    setAuth: vi.fn(),
    clearAuth: vi.fn(),
  },
}));

import { authApi } from '../api/auth';

const renderWithProviders = (component) => {
  return render(
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            {component}
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
};

describe('Login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows inline error on 400 response and does not store anything', async () => {
    authApi.login.mockRejectedValueOnce({
      message: 'Invalid credentials!',
      status: 400,
    });

    renderWithProviders(<Login />);

    // Fill form
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    // Wait for error
    await waitFor(() => {
      expect(screen.getByText(/invalid credentials/i)).toBeInTheDocument();
    });

    // Should not have called setAuth
    expect(authApi.setAuth).not.toHaveBeenCalled();
  });

  it('navigates on successful login', async () => {
    authApi.login.mockResolvedValueOnce({
      token: 'fake-token',
      userId: '507f1f77bcf86cd799439011',
    });

    // Mock user profile fetch
    vi.mock('../../api/users', () => ({
      usersApi: {
        getProfile: vi.fn().mockResolvedValue({
          username: 'testuser',
          email: 'test@example.com',
          createdAt: new Date().toISOString(),
          repositories: [],
          followedUsers: [],
          starRepos: [],
        }),
      },
    }));

    renderWithProviders(<Login />);

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(authApi.setAuth).toHaveBeenCalledWith('fake-token', '507f1f77bcf86cd799439011');
    });
  });
});