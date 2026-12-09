import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { AuthProvider } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';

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

describe('ProtectedRoute', () => {
  it('redirects to /auth when there is no token', async () => {
    const TestComponent = () => (
      <Routes>
        <Route
          path="/protected"
          element={
            <ProtectedRoute>
              <div data-testid="protected-content">Protected</div>
            </ProtectedRoute>
          }
        />
        <Route path="/auth" element={<div data-testid="login-page">Login</div>} />
      </Routes>
    );

    renderWithProviders(<TestComponent />);

    // Should redirect to login
    await waitFor(() => {
      expect(screen.getByTestId('login-page')).toBeInTheDocument();
    });
  });

  it('shows protected content when authenticated', async () => {
    // Mock authenticated user
    vi.mock('../../context/AuthContext', async () => {
      const actual = await vi.importActual('../../context/AuthContext');
      return {
        ...actual,
        useAuth: () => ({
          isAuthenticated: true,
          loading: false,
          user: { id: '507f1f77bcf86cd799439011', username: 'test' },
        }),
      };
    });

    const TestComponent = () => (
      <Routes>
        <Route
          path="/protected"
          element={
            <ProtectedRoute>
              <div data-testid="protected-content">Protected</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    );

    renderWithProviders(<TestComponent />);

    await waitFor(() => {
      expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    });
  });
});