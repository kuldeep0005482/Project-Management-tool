import client from './client';

export const usersApi = {
  async getProfile(userId) {
    const response = await client.get(`/userProfile/${userId}`);
    return response.data;
  },
};