import React, { createContext, useContext, useState, useEffect } from 'react';
import { doctorAuthAPI } from '../services/api';

const DoctorAuthContext = createContext(null);

export const DoctorAuthProvider = ({ children }) => {
  const [doctor, setDoctor] = useState(() => {
    const saved = localStorage.getItem('doctor_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('doctor_access_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem('doctor_access_token');
      if (storedToken) {
        try {
          const profile = await doctorAuthAPI.getProfile();
          setDoctor(profile);
          localStorage.setItem('doctor_user', JSON.stringify(profile));
        } catch (err) {
          console.warn('Doctor token verification failed:', err);
          logout();
        }
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (email, password) => {
    const data = await doctorAuthAPI.login(email, password);
    setToken(data.access_token);
    setDoctor(data.doctor);
    localStorage.setItem('doctor_access_token', data.access_token);
    localStorage.setItem('doctor_user', JSON.stringify(data.doctor));
    return data;
  };

  const acceptInvite = async (invitationToken, payload) => {
    const data = await doctorAuthAPI.acceptInvite(invitationToken, payload);
    setToken(data.access_token);
    setDoctor(data.doctor);
    localStorage.setItem('doctor_access_token', data.access_token);
    localStorage.setItem('doctor_user', JSON.stringify(data.doctor));
    return data;
  };

  const updateProfile = async (updates) => {
    const updated = await doctorAuthAPI.updateProfile(updates);
    setDoctor(updated);
    localStorage.setItem('doctor_user', JSON.stringify(updated));
    return updated;
  };

  const logout = () => {
    setDoctor(null);
    setToken(null);
    localStorage.removeItem('doctor_access_token');
    localStorage.removeItem('doctor_user');
  };

  return (
    <DoctorAuthContext.Provider
      value={{
        doctor,
        token,
        isAuthenticated: !!token && !!doctor,
        loading,
        login,
        acceptInvite,
        updateProfile,
        logout
      }}
    >
      {children}
    </DoctorAuthContext.Provider>
  );
};

export const useDoctorAuth = () => {
  const context = useContext(DoctorAuthContext);
  if (!context) {
    throw new Error('useDoctorAuth must be used within a DoctorAuthProvider');
  }
  return context;
};

export default DoctorAuthContext;
