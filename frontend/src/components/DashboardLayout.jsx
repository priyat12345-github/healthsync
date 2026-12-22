import React, { useState } from 'react';
import Sidebar from './Sidebar';
import Alert from './Alert';

export const DashboardLayout = ({ children, title, subtitle, actions }) => {
  const [notice, setNotice] = useState('');

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-4rem)]">
      <Sidebar onNotice={(msg) => setNotice(msg)} />
      <div className="flex-1 bg-slate-50/70 p-4 sm:p-6 lg:p-8 overflow-y-auto">
        {notice && (
          <div className="mb-6">
            <Alert
              type="info"
              title="Feature Pipeline"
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
      </div>
    </div>
  );
};

export default DashboardLayout;
