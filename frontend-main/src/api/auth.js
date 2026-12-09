import client from './client';
import { STORAGE_KEYS } from '../routes/paths';

const USER_ID_REGEX = /^[a-f0-9]{24}$/;

export const authApi = {
  async signup({ username, email, password }) {
    const response = await client.post('/signup', { username, email, password });
    return response.data; // { token, userId }
  },

  async login({ email, password }) {
    const response = await client.post('/login', { email, password });
    return response.data; // { token, userId }
  },

  async getProfile(userId) {
    const response = await client.get(`/userProfile/${userId}`);
    return response.data;
  },

  // Client-side helpers
  setAuth(token, userId) {
    try {
      localStorage.setItem(STORAGE_KEYS.TOKEN, token);
      if (userId && USER_ID_REGEX.test(userId)) {
        localStorage.setItem(STORAGE_KEYS.USER_ID, userId);
      }
    } catch (e) {
      // localStorage unavailable
    }
  },

  clearAuth() {
    try {
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER_ID);
    } catch (e) {
      // ignore
    }
  },

  getStoredUserId() {
    try {
      const id = localStorage.getItem(STORAGE_KEYS.USER_ID);
      return id && USER_ID_REGEX.test(id) ? id : null;
    } catch (e) {
      return null;
    }
  },

  getStoredToken() {
    try {
      return localStorage.getItem(STORAGE_KEYS.TOKEN);
    } catch (e) {
      return null;
    }
  },

  isAuthenticated() {
    return !!this.getStoredToken() && !!this.getStoredUserId();
  },
};