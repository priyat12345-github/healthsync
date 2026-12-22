import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import DashboardPage from './pages/DashboardPage';
import ProfilePage from './pages/ProfilePage';
import Chat from './pages/Chat';
import SymptomAnalysisPage from './pages/SymptomAnalysisPage';
import MedicalReportPage from './pages/MedicalReportPage';
import DoctorHospitalDiscoveryPage from './pages/DoctorHospitalDiscoveryPage';
import AppointmentsPage from './pages/AppointmentsPage';
import SurgeryCarePage from './pages/SurgeryCarePage';
import DashboardLayout from './components/DashboardLayout';
import { Clock, ArrowLeft } from 'lucide-react';

// Reusable Coming Soon placeholder for future milestones
const ComingSoonPage = ({ title, milestone }) => (
  <ProtectedRoute>
    <DashboardLayout title={title} subtitle="Feature Roadmap">
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto my-8 shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
          <Clock className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-slate-800">{title}</h2>
        <p className="text-xs text-slate-500 mt-2 leading-relaxed">
          This service is scheduled for implementation in <strong>{milestone}</strong>.
          Milestone 2 focuses on core patient authentication, dashboard navigation, and profile management.
        </p>
        <Link
          to="/dashboard"
          className="mt-6 inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Return to Dashboard
        </Link>
      </div>
    </DashboardLayout>
  </ProtectedRoute>
);

// 404 Component
const NotFoundPage = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
    <h1 className="text-6xl font-black text-slate-300">404</h1>
    <h2 className="text-xl font-bold text-slate-800 mt-2">Page Not Found</h2>
    <p className="text-sm text-slate-500 mt-1">The requested page does not exist on HealthSync.</p>
    <Link
      to="/"
      className="mt-6 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700"
    >
      Return Home
    </Link>
  </div>
);

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
          <Navbar />

          <main className="flex-1">
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />

              {/* Milestone 2 Operational Protected Routes */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Milestone 3 AI Health Assistant Protected Route */}
              <Route
                path="/chat"
                element={
                  <ProtectedRoute>
                    <Chat />
                  </ProtectedRoute>
                }
              />

              {/* Milestone 4 Symptom Analysis Protected Route */}
              <Route
                path="/symptoms"
                element={
                  <ProtectedRoute>
                    <SymptomAnalysisPage />
                  </ProtectedRoute>
                }
              />

              {/* Milestone 5 Medical Report Analyzer Protected Route */}
              <Route
                path="/reports"
                element={
                  <ProtectedRoute>
                    <MedicalReportPage />
                  </ProtectedRoute>
                }
              />
              {/* Milestone 6 Doctor & Hospital Discovery Protected Routes */}
              <Route
                path="/doctors-hospitals"
                element={
                  <ProtectedRoute>
                    <DoctorHospitalDiscoveryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctors"
                element={
                  <ProtectedRoute>
                    <DoctorHospitalDiscoveryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hospitals"
                element={
                  <ProtectedRoute>
                    <DoctorHospitalDiscoveryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/appointments"
                element={
                  <ProtectedRoute>
                    <AppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/surgery-care"
                element={
                  <ProtectedRoute>
                    <SurgeryCarePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/surgery-care/:id"
                element={
                  <ProtectedRoute>
                    <SurgeryCarePage />
                  </ProtectedRoute>
                }
              />
              <Route path="/surgery" element={<Navigate to="/surgery-care" replace />} />

              {/* Catch-all 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>

          {/* Global Footer */}
          <footer className="bg-white border-t border-slate-200 py-6 px-4 text-center text-xs text-slate-500 space-y-2">
            <p className="font-semibold text-slate-700">
              HealthSync – AI That Cares • Academic Functional Prototype
            </p>
            <p className="max-w-2xl mx-auto leading-relaxed text-slate-400">
              Medical Disclaimer: HealthSync is developed for educational and experimental demonstration. 
              Information provided by this application is not intended as medical advice, clinical diagnosis, or treatment. 
              Always consult qualified healthcare professionals for medical conditions.
            </p>
            <p>© {new Date().getFullYear()} HealthSync Platform. All rights reserved.</p>
          </footer>
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
