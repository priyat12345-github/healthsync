import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import DoctorLoginPage from './pages/DoctorLoginPage';
import DoctorAcceptInvitePage from './pages/DoctorAcceptInvitePage';
import DoctorDashboardPage from './pages/DoctorDashboardPage';
import DoctorProfilePage from './pages/DoctorProfilePage';
import DoctorAppointmentsPage from './pages/DoctorAppointmentsPage';
import DoctorSurgeryCarePage from './pages/DoctorSurgeryCarePage';

export default function App() {
  return (
    <Routes>
      {/* Public Doctor Auth Routes */}
      <Route path="/login" element={<DoctorLoginPage />} />
      <Route path="/accept-invite" element={<DoctorAcceptInvitePage />} />

      {/* Protected Doctor Clinical Workspace Routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DoctorDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/appointments"
        element={
          <ProtectedRoute>
            <DoctorAppointmentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/surgery-care"
        element={
          <ProtectedRoute>
            <DoctorSurgeryCarePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <DoctorProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Root and Fallback Navigation */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
