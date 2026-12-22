import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach Doctor JWT token to every request automatically
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('doctor_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle 401s
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear token if expired or unauthorized
      if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/accept-invite')) {
        localStorage.removeItem('doctor_access_token');
        localStorage.removeItem('doctor_user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const doctorAuthAPI = {
  // Doctor Login
  login: async (email, password) => {
    const response = await api.post('/doctor/login', { email, password });
    return response.data;
  },

  // Validate Invitation Token
  validateInvite: async (token) => {
    const response = await api.get(`/doctor/invite/${token}`);
    return response.data;
  },

  // Accept Invitation & Activate Account
  acceptInvite: async (token, payload) => {
    const response = await api.post(`/doctor/invite/${token}/accept`, payload);
    return response.data;
  },

  // Get Current Authenticated Doctor Profile
  getProfile: async () => {
    const response = await api.get('/doctor/me');
    return response.data;
  },

  // Update Doctor Profile
  updateProfile: async (payload) => {
    const response = await api.put('/doctor/profile', payload);
    return response.data;
  },

  // Helper endpoint to generate an invitation for testing/dev
  createInvite: async (payload) => {
    const response = await api.post('/doctor/invite', payload);
    return response.data;
  },

  // Milestone 8: Doctor Appointments
  listAppointments: async (statusFilter) => {
    const params = statusFilter && statusFilter !== 'ALL' ? { status: statusFilter } : {};
    const response = await api.get('/doctor/appointments', { params });
    return response.data;
  },

  getAppointmentStats: async () => {
    const response = await api.get('/doctor/appointments/stats');
    return response.data;
  },

  acceptAppointment: async (appointmentId) => {
    const response = await api.patch(`/appointments/${appointmentId}/accept`);
    return response.data;
  },

  rejectAppointment: async (appointmentId, reason) => {
    const response = await api.patch(`/appointments/${appointmentId}/reject`, { reason });
    return response.data;
  },

  completeAppointment: async (appointmentId) => {
    const response = await api.patch(`/appointments/${appointmentId}/complete`);
    return response.data;
  }
};

export const doctorSurgeryCareAPI = {
  createCarePlan: async (payload) => {
    const response = await api.post('/surgery-care', payload);
    return response.data;
  },
  listCarePlans: async (phase) => {
    const params = phase ? { phase } : {};
    const response = await api.get('/surgery-care/doctor', { params });
    return response.data;
  },
  getCarePlan: async (id) => {
    const response = await api.get(`/surgery-care/${id}`);
    return response.data;
  },
  getStats: async () => {
    const response = await api.get('/surgery-care/doctor/stats');
    return response.data;
  },
  addCondition: async (careId, payload) => {
    const response = await api.post(`/surgery-care/${careId}/conditions`, payload);
    return response.data;
  },
  updateCondition: async (careId, condId, payload) => {
    const response = await api.patch(`/surgery-care/${careId}/conditions/${condId}`, payload);
    return response.data;
  },
  removeCondition: async (careId, condId) => {
    const response = await api.delete(`/surgery-care/${careId}/conditions/${condId}`);
    return response.data;
  },
  decideReadiness: async (careId, payload) => {
    const response = await api.post(`/surgery-care/${careId}/ready`, payload);
    return response.data;
  },
  transitionPhase: async (careId, payload) => {
    const response = await api.post(`/surgery-care/${careId}/transition-phase`, payload);
    return response.data;
  },
  uploadMedia: async (formData) => {
    const response = await api.post('/surgery-care/upload-media', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
};

export const doctorChatCareAPI = {
  listConversations: async () => {
    const response = await api.get('/conversations');
    return response.data;
  },
  getCareConversation: async (careId) => {
    const response = await api.get(`/conversations/care/${careId}`);
    return response.data;
  },
  getMessages: async (convId) => {
    const response = await api.get(`/conversations/${convId}/messages`);
    return response.data;
  },
  sendMessage: async (convId, payload) => {
    const response = await api.post(`/conversations/${convId}/messages`, payload);
    return response.data;
  },
  markRead: async (convId) => {
    const response = await api.patch(`/conversations/${convId}/read`);
    return response.data;
  },
  getAISummary: async (convId) => {
    const response = await api.get(`/conversations/${convId}/ai-summary`);
    return response.data;
  },
};

export const doctorNotificationAPI = {
  getNotifications: async (params = {}) => {
    const response = await api.get('/notifications', { params });
    return response.data;
  },
  getUnreadCount: async () => {
    const response = await api.get('/notifications/unread-count');
    return response.data;
  },
  markAsRead: async (id) => {
    const response = await api.patch(`/notifications/${id}/read`);
    return response.data;
  },
  markAllAsRead: async () => {
    const response = await api.patch('/notifications/read-all');
    return response.data;
  },
};

export const doctorAnalyticsAPI = {
  getDoctorAnalytics: async () => {
    const response = await api.get('/analytics/doctor');
    return response.data;
  },
};

export const doctorApi = doctorAuthAPI;

export default api;
