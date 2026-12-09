import axios from 'axios';
import { STORAGE_KEYS } from '../routes/paths';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3002';

const client = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach auth token
client.interceptors.request.use(
  (config) => {
    try {
      const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (e) {
      // localStorage unavailable
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: normalize errors, handle 401
client.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalizedError = {
      message: 'An unexpected error occurred',
      status: 0,
    };

    if (error.response) {
      normalizedError.status = error.response.status;
      normalizedError.message = error.response.data?.message || error.response.data?.error || `HTTP ${error.response.status}`;
    } else if (error.request) {
      normalizedError.message = 'Network error. Please check your connection.';
    } else {
      normalizedError.message = error.message;
    }

    // Handle token expiry
    if (normalizedError.status === 401 || normalizedError.status === 403) {
      try {
        localStorage.removeItem(STORAGE_KEYS.TOKEN);
        localStorage.removeItem(STORAGE_KEYS.USER_ID);
      } catch (e) {
        // ignore
      }
      // Redirect will be handled by ProtectedRoute on next render
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: normalizedError.message }));
    }

    return Promise.reject(normalizedError);
  }
);

export default client;