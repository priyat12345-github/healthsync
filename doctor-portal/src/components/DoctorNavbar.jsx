import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Stethoscope, LogOut, ShieldCheck, User } from 'lucide-react';
import { useDoctorAuth } from '../context/DoctorAuthContext';
import NotificationBell from './NotificationBell';

export const DoctorNavbar = () => {
  const { doctor, isAuthenticated, logout } = useDoctorAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200">
      {/* Top Clinical Security Bar */}
      <div className="bg-indigo-900 text-indigo-100 text-xs py-1 px-4 text-center flex items-center justify-center gap-2">
        <ShieldCheck className="w-3.5 h-3.5 text-indigo-300" />
        <span>
          <strong>HealthSync Doctor Portal:</strong> Certified Healthcare Professional Workspace • Confidential & Encrypted
        </span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo / Branding */}
          <Link to="/dashboard" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-teal-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/20 group-hover:scale-105 transition-transform">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold bg-gradient-to-r from-indigo-700 to-teal-800 bg-clip-text text-transparent">
                  HealthSync
                </span>
                <span className="text-[10px] bg-indigo-100 text-indigo-800 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Doctor Portal
                </span>
              </div>
              <span className="block text-[10px] font-medium tracking-wider text-slate-400 uppercase -mt-0.5">
                Physician Care Workspace
              </span>
            </div>
          </Link>

          {/* Right User Actions */}
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <NotificationBell />
                <Link
                  to="/profile"
                  className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200/80 px-3 py-1.5 rounded-full border border-slate-200 transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">
                    {doctor?.name ? doctor.name.replace('Dr. ', '').charAt(0) : 'D'}
                  </div>
                  <div className="text-left">
                    <span className="block text-xs font-bold text-slate-800 max-w-[130px] truncate">
                      {doctor?.name || 'Physician'}
                    </span>
                    <span className="block text-[10px] text-indigo-600 font-semibold -mt-0.5 truncate">
                      {doctor?.specialization || 'Specialist'}
                    </span>
                  </div>
                </Link>

                <button
                  onClick={handleLogout}
                  type="button"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-600 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg transition-colors"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors"
              >
                Doctor Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default DoctorNavbar;
