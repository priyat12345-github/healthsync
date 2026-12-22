import React from 'react';
import { AlertCircle, CheckCircle, Info, AlertTriangle, X } from 'lucide-react';

const alertConfig = {
  error: {
    bg: 'bg-rose-50 border-rose-200 text-rose-800',
    icon: <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />,
  },
  success: {
    bg: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    icon: <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />,
  },
  warning: {
    bg: 'bg-amber-50 border-amber-200 text-amber-800',
    icon: <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />,
  },
  info: {
    bg: 'bg-indigo-50 border-indigo-200 text-indigo-800',
    icon: <Info className="w-5 h-5 text-indigo-600 flex-shrink-0" />,
  },
};

export const Alert = ({ type = 'info', title, message, onClose }) => {
  const config = alertConfig[type] || alertConfig.info;

  return (
    <div
      role="alert"
      className={`rounded-2xl border p-4 text-xs sm:text-sm flex items-start gap-3 shadow-sm transition-all ${config.bg}`}
    >
      <div className="mt-0.5">{config.icon}</div>
      <div className="flex-1">
        {title && <h5 className="font-bold mb-0.5">{title}</h5>}
        <div className="leading-relaxed">{message}</div>
      </div>
      {onClose && (
        <button
          onClick={onClose}
          type="button"
          className="text-current opacity-60 hover:opacity-100 transition-opacity p-1 rounded-lg"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

export default Alert;
