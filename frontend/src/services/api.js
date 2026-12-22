import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
});

// Request interceptor to attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('healthsync_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle expired or unauthorized sessions
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      if (localStorage.getItem('healthsync_token')) {
        localStorage.removeItem('healthsync_token');
        localStorage.removeItem('healthsync_user');
        sessionStorage.setItem('healthsync_session_notice', 'Your session has expired. Please login again.');
        window.dispatchEvent(new Event('auth-logout'));
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  signup: async (userData) => {
    const response = await api.post('/auth/signup', userData);
    return response.data;
  },
  login: async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    return response.data;
  },
  getCurrentUser: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },
  updateProfile: async (updates) => {
    const response = await api.put('/auth/profile', updates);
    return response.data;
  }
};

export const chatAPI = {
  sendMessage: async (message, sessionId = null) => {
    const response = await api.post('/chat', { message, session_id: sessionId });
    return response.data;
  },
  getHistory: async () => {
    const response = await api.get('/chat/history');
    return response.data;
  },
  getSessions: async () => {
    const response = await api.get('/chat/history');
    return response.data;
  },
  getSessionMessages: async (sessionId) => {
    const response = await api.get(`/chat/${sessionId}`);
    return response.data;
  },
  deleteSession: async (sessionId) => {
    const response = await api.delete(`/chat/${sessionId}`);
    return response.data;
  },
  createSession: async () => {
    const response = await api.post('/chat/session');
    return response.data;
  }
};

export const symptomAPI = {
  analyzeSymptoms: async (payload) => {
    const response = await api.post('/symptoms/analyze', payload);
    return response.data;
  },
  getHistory: async () => {
    const response = await api.get('/symptoms/history');
    return response.data;
  },
  getRecord: async (recordId) => {
    const response = await api.get(`/symptoms/${recordId}`);
    return response.data;
  },
  deleteRecord: async (recordId) => {
    const response = await api.delete(`/symptoms/${recordId}`);
    return response.data;
  }
};

export const reportAPI = {
  uploadReport: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post('/reports/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },
  listReports: async () => {
    const response = await api.get('/reports/history');
    return response.data;
  },
  getHistory: async () => {
    const response = await api.get('/reports/history');
    return response.data;
  },
  getReport: async (id) => {
    const response = await api.get(`/reports/${id}`);
    return response.data;
  },
  getReportDetail: async (id) => {
    const response = await api.get(`/reports/${id}`);
    return response.data;
  },
  deleteReport: async (id) => {
    const response = await api.delete(`/reports/${id}`);
    return response.data;
  }
};

export const doctorAPI = {
  getDoctors: async (params = {}) => {
    const response = await api.get('/doctors', { params });
    return response.data;
  },
  getDoctorDetail: async (id) => {
    const response = await api.get(`/doctors/${id}`);
    return response.data;
  },
  getSpecializations: async () => {
    const response = await api.get('/doctors/specializations');
    return response.data;
  },
  getLocations: async () => {
    const response = await api.get('/doctors/locations');
    return response.data;
  }
};

export const hospitalAPI = {
  getHospitals: async (params = {}) => {
    const response = await api.get('/hospitals', { params });
    return response.data;
  },
  getHospitalDetail: async (id) => {
    const response = await api.get(`/hospitals/${id}`);
    return response.data;
  },
  getSpecialties: async () => {
    const response = await api.get('/hospitals/specialties');
    return response.data;
  },
  getLocations: async () => {
    const response = await api.get('/hospitals/locations');
    return response.data;
  }
};

export const appointmentAPI = {
  requestAppointment: async (payload) => {
    const response = await api.post('/appointments', payload);
    return response.data;
  },
  bookAppointment: async (payload) => {
    const response = await api.post('/appointments', payload);
    return response.data;
  },
  listAppointments: async () => {
    const response = await api.get('/appointments');
    return response.data;
  },
  updateAppointment: async (id, payload) => {
    const response = await api.put(`/appointments/${id}`, payload);
    return response.data;
  },
  cancelAppointment: async (id) => {
    const response = await api.patch(`/appointments/${id}/cancel`);
    return response.data;
  }
};

export const surgeryAPI = {
  createSurgery: async (payload) => {
    const response = await api.post('/surgery', payload);
    return response.data;
  },
  listSurgeries: async () => {
    const response = await api.get('/surgery');
    return response.data;
  },
  toggleChecklist: async (surgeryId, itemId, completed) => {
    const response = await api.put(`/surgery/${surgeryId}/checklist/${itemId}`, { completed });
    return response.data;
  },
  logHealth: async (surgeryId, payload) => {
    const response = await api.post(`/surgery/${surgeryId}/health-log`, payload);
    return response.data;
  },
  getHealthLogs: async (surgeryId) => {
    const response = await api.get(`/surgery/${surgeryId}/health-log`);
    return response.data;
  },
  getAllHealthLogs: async () => {
    const response = await api.get('/surgery/health-logs/all');
    return response.data;
  }
};

export const dashboardAPI = {
  getDashboard: async () => {
    const response = await api.get('/dashboard');
    return response.data;
  }
};

export const surgeryCareAPI = {
  getPatientCarePlans: async () => {
    const response = await api.get('/surgery-care/patient');
    return response.data;
  },
  getCarePlan: async (careId) => {
    const response = await api.get(`/surgery-care/${careId}`);
    return response.data;
  },
  submitCondition: async (careId, conditionId, payload) => {
    const response = await api.post(`/surgery-care/${careId}/conditions/${conditionId}/submit`, payload);
    return response.data;
  },
  submitRecoveryUpdate: async (careId, payload) => {
    const response = await api.post(`/surgery-care/${careId}/recovery-updates`, payload);
    return response.data;
  },
  uploadMedia: async (formData) => {
    const response = await api.post('/surgery-care/upload-media', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
};

export const chatCareAPI = {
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

export const notificationAPI = {
  getNotifications: async (params = {}) => {
    const response = await api.get('/notifications', { params });
    return response.data;
  },
  getUnreadCount: async () => {
    const response = await api.get('/notifications/unread-count');
    return response.data;
  },
  markAsRead: async (notificationId) => {
    const response = await api.patch(`/notifications/${notificationId}/read`);
    return response.data;
  },
  markAllAsRead: async () => {
    const response = await api.patch('/notifications/read-all');
    return response.data;
  },
};

export const analyticsAPI = {
  getPatientAnalytics: async () => {
    const response = await api.get('/analytics/patient');
    return response.data;
  },
};

export default api;
