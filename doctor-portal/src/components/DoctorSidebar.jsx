import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UserCheck,
  Calendar,
  ClipboardList,
  ShieldAlert,
  LogOut,
  Hospital
} from 'lucide-react';
import { useDoctorAuth } from '../context/DoctorAuthContext';

export const DoctorSidebar = ({ onNotice }) => {
  const { doctor, logout } = useDoctorAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, isReady: true },
    { to: '/profile', label: 'Doctor Profile', icon: <UserCheck className="w-4 h-4" />, isReady: true },
    { to: '/appointments', label: 'Patient Appointments', icon: <Calendar className="w-4 h-4" />, isReady: true },
    { to: '/surgery-care', label: 'Surgery Care & Monitoring', icon: <ClipboardList className="w-4 h-4" />, isReady: true }
  ];

  const handlePlaceholderClick = (e, label, milestone) => {
    e.preventDefault();
    if (onNotice) {
      onNotice(`${label} management will be activated in Milestone ${milestone || '8'}.`);
    } else {
      alert(`${label} - Scheduled for Milestone ${milestone || '8'}.`);
    }
  };

  return (
    <aside className="w-full lg:w-64 bg-white border-r border-slate-200 lg:min-h-[calc(100vh-4rem)] p-4 flex flex-col justify-between">
      <div className="space-y-6">
        {/* Doctor Identity Badge */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50 to-teal-50 border border-indigo-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-sm flex-shrink-0">
            {doctor?.name ? doctor.name.replace('Dr. ', '').charAt(0) : 'D'}
          </div>
          <div className="overflow-hidden">
            <h4 className="text-xs font-bold text-slate-800 truncate">
              {doctor?.name || 'Physician'}
            </h4>
            <p className="text-[11px] text-indigo-700 font-medium truncate flex items-center gap-1">
              <Hospital className="w-3 h-3 text-indigo-500 flex-shrink-0" />
              <span>{doctor?.hospital || 'HealthSync Clinic'}</span>
            </p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Practice Management
          </p>
          {navItems.map((item) => {
            if (item.isReady) {
              return (
                <NavLink
                  key={item.label}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                </NavLink>
              );
            }

            return (
              <button
                key={item.label}
                type="button"
                onClick={(e) => handlePlaceholderClick(e, item.label, item.milestone)}
                className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded-xl transition-colors group text-left"
              >
                <div className="flex items-center gap-3">
                  <span className="text-slate-400 group-hover:text-slate-600 transition-colors">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </div>
                <span className="text-[9px] font-bold bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded border border-indigo-100">
                  {item.milestone}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Logout & Legal */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <button
          onClick={handleLogout}
          type="button"
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>

        <div className="text-[11px] text-slate-400 flex items-start gap-2 pt-2 border-t border-slate-50">
          <ShieldAlert className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0 mt-0.5" />
          <span>Restricted to accredited healthcare providers.</span>
        </div>
      </div>
    </aside>
  );
};

export default DoctorSidebar;
