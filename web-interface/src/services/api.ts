import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8080';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const response = await axios.post(`${API_URL}/api/v1/auth/refresh`, {
            refresh_token: refreshToken,
          });
          localStorage.setItem('token', response.data.access_token);
          localStorage.setItem('refreshToken', response.data.refresh_token);
          error.config.headers.Authorization = `Bearer ${response.data.access_token}`;
          return api.request(error.config);
        } catch (refreshError) {
          localStorage.removeItem('token');
          localStorage.removeItem('refreshToken');
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (username: string, password: string) =>
    api.post('/api/v1/auth/login', new URLSearchParams({ username, password }), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }),
  register: (data: { email: string; username: string; password: string; full_name?: string }) =>
    api.post('/api/v1/auth/register', data),
  logout: (refreshToken: string) =>
    api.post('/api/v1/auth/logout', { refresh_token: refreshToken }),
  getCurrentUser: () => api.get('/api/v1/users/me'),
  refreshToken: (refreshToken: string) =>
    api.post('/api/v1/auth/refresh', { refresh_token: refreshToken }),
};

export const sessionApi = {
  getSessions: (skip = 0, limit = 50) =>
    api.get(`/api/v1/sessions?skip=${skip}&limit=${limit}`),
  getSession: (id: string) => api.get(`/api/v1/sessions/${id}`),
  createSession: (data: { title?: string; description?: string }) =>
    api.post('/api/v1/sessions', data),
  updateSession: (id: string, data: any) =>
    api.put(`/api/v1/sessions/${id}`, data),
  deleteSession: (id: string) => api.delete(`/api/v1/sessions/${id}`),
  endSession: (id: string) => api.post(`/api/v1/sessions/${id}/end`),
  chat: (sessionId: string, message: string) =>
    api.post(`/api/v1/sessions/${sessionId}/chat`, { message }),
  getMessages: (sessionId: string, skip = 0, limit = 100) =>
    api.get(`/api/v1/sessions/${sessionId}/messages?skip=${skip}&limit=${limit}`),
};

export const toolApi = {
  getTools: (category?: string) => {
    const params = category ? `?category=${category}` : '';
    return api.get(`/api/v1/tools${params}`);
  },
  getTool: (id: string) => api.get(`/api/v1/tools/${id}`),
  getCategories: () => api.get('/api/v1/tools/categories'),
};

export const executionApi = {
  submitExecution: (toolName: string, parameters: Record<string, any>) =>
    api.post('/api/v1/executions/submit', { tool_name: toolName, parameters }),
  getExecutions: (taskId?: string) => {
    const params = taskId ? `?task_id=${taskId}` : '';
    return api.get(`/api/v1/executions${params}`);
  },
  getExecution: (id: string) => api.get(`/api/v1/executions/${id}`),
  cancelExecution: (id: string) => api.post(`/api/v1/executions/${id}/cancel`),
};

export const taskApi = {
  getTasks: (sessionId?: string, status?: string) => {
    const params = new URLSearchParams();
    if (sessionId) params.append('session_id', sessionId);
    if (status) params.append('status', status);
    return api.get(`/api/v1/tasks?${params.toString()}`);
  },
  getTask: (id: string) => api.get(`/api/v1/tasks/${id}`),
  createTask: (data: { title: string; description?: string; session_id?: string }) =>
    api.post('/api/v1/tasks', data),
  updateTask: (id: string, data: any) => api.put(`/api/v1/tasks/${id}`, data),
  deleteTask: (id: string) => api.delete(`/api/v1/tasks/${id}`),
};

export default api;
