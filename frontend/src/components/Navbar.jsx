import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { HeartPulse, User, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';

export const Navbar = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200">
      {/* Informational Disclaimer Bar */}
      <div className="bg-emerald-800 text-emerald-50 text-xs py-1 px-4 text-center flex items-center justify-center gap-2">
        <ShieldAlert className="w-3.5 h-3.5 text-emerald-300" />
        <span>
          <strong>HealthSync AI prototype:</strong> Informational guidance only. Not a medical diagnosis. In emergencies, call your local emergency service.
        </span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform">
              <HeartPulse className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <span className="text-xl font-bold bg-gradient-to-r from-emerald-700 to-teal-800 bg-clip-text text-transparent">
                HealthSync
              </span>
              <span className="block text-[10px] font-medium tracking-wider text-slate-500 uppercase -mt-1">
                AI That Cares
              </span>
            </div>
          </Link>

          {/* Navigation Items */}
          <nav className="hidden md:flex items-center gap-6">
            <Link
              to="/"
              className={`text-sm font-medium transition-colors ${
                location.pathname === '/' ? 'text-emerald-700' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Home
            </Link>
            {isAuthenticated && (
              <>
                <Link
                  to="/dashboard"
                  className={`text-sm font-medium transition-colors ${
                    location.pathname === '/dashboard' ? 'text-emerald-700' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Dashboard
                </Link>
                <Link
                  to="/doctors-hospitals"
                  className={`text-sm font-medium transition-colors ${
                    location.pathname.startsWith('/doctors') || location.pathname.startsWith('/hospitals') ? 'text-emerald-700' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Find Providers
                </Link>
                <Link
                  to="/appointments"
                  className={`text-sm font-medium transition-colors ${
                    location.pathname === '/appointments' ? 'text-emerald-700 font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  My Appointments
                </Link>
                <Link
                  to="/surgery-care"
                  className={`text-sm font-medium transition-colors ${
                    location.pathname.startsWith('/surgery') ? 'text-emerald-700 font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Surgery Care
                </Link>
                <Link
                  to="/profile"
                  className={`text-sm font-medium transition-colors ${
                    location.pathname === '/profile' ? 'text-emerald-700 font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Profile
                </Link>
              </>
            )}
          </nav>

          {/* User Auth Actions */}
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <NotificationBell />
                <div className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200/80 px-3 py-1.5 rounded-full border border-slate-200 transition-colors">
                  <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-semibold">
                    {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <span className="text-xs font-semibold text-slate-700 max-w-[120px] truncate">
                    {user?.name || 'Patient'}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-600 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg transition-colors"
                  title="Logout"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm shadow-emerald-600/20 transition-all hover:shadow-md"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
