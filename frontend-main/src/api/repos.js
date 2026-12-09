import client from './client';

export const reposApi = {
  async getAll() {
    const response = await client.get('/repo/all');
    return Array.isArray(response.data) ? response.data : [];
  },

  async getByUser(userId) {
    try {
      const response = await client.get(`/repo/user/${userId}`);
      return Array.isArray(response.data?.repositories) ? response.data.repositories : [];
    } catch (error) {
      // 404 = no repositories, treat as empty
      if (error.status === 404) {
        return [];
      }
      throw error;
    }
  },

  async getById(id) {
    const response = await client.get(`/repo/${id}`);
    return Array.isArray(response.data) && response.data.length > 0 ? response.data[0] : null;
  },

  async create({ owner, name, description, visibility }) {
    const response = await client.post('/repo/create', {
      owner,
      name,
      description: description || '',
      visibility: Boolean(visibility),
      content: [],
      issues: [],
    });
    return response.data; // { message, repositoryID }
  },

  async update(id, { content, description }) {
    const response = await client.put(`/repo/update/${id}`, {
      content: content || '',
      description: description || '',
    });
    return response.data;
  },

  async toggleVisibility(id) {
    const response = await client.patch(`/repo/toggle/${id}`);
    return response.data;
  },

  async delete(id) {
    const response = await client.delete(`/repo/delete/${id}`);
    return response.data;
  },
};