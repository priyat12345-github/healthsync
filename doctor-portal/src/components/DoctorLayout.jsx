import React, { useState } from 'react';
import DoctorNavbar from './DoctorNavbar';
import DoctorSidebar from './DoctorSidebar';
import Alert from './Alert';

export const DoctorLayout = ({ children, title, subtitle, actions }) => {
  const [notice, setNotice] = useState('');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <DoctorNavbar />

      <div className="flex-1 flex flex-col lg:flex-row">
        <DoctorSidebar onNotice={(msg) => setNotice(msg)} />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-7xl">
          {notice && (
            <div className="mb-6">
              <Alert
                type="info"
                title="Clinical Feature Roadmap"
                message={notice}
                onClose={() => setNotice('')}
              />
            </div>
          )}

          {(title || actions) && (
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-slate-200">
              <div>
                {title && <h1 className="text-2xl font-extrabold text-slate-900">{title}</h1>}
                {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>}
              </div>
              {actions && <div className="flex items-center gap-3">{actions}</div>}
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Global Doctor Portal Footer */}
      <footer className="bg-white border-t border-slate-200 py-5 px-4 text-center text-xs text-slate-500 space-y-1">
        <p className="font-semibold text-slate-700">
          HealthSync Doctor Portal • Clinical Management System
        </p>
        <p className="text-[11px] text-slate-400">
          Confidential medical personnel workspace. Compliant with HIPAA and Indian Digital Personal Data Protection guidelines.
        </p>
      </footer>
    </div>
  );
};

export default DoctorLayout;
