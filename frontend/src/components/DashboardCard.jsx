import React from 'react';
import { ArrowRight } from 'lucide-react';

export const DashboardCard = ({ 
  icon, 
  title, 
  description, 
  actionText = "Access Module", 
  onClick, 
  badge = "Coming Soon",
  isReady = false 
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group">
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center group-hover:scale-105 transition-transform text-emerald-600">
            {icon}
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            isReady 
              ? 'bg-emerald-100 text-emerald-800' 
              : 'bg-slate-100 text-slate-600'
          }`}>
            {badge}
          </span>
        </div>

        <h3 className="font-bold text-slate-900 text-sm mb-1">{title}</h3>
        <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
      </div>

      <button
        onClick={onClick}
        type="button"
        className="mt-4 pt-3 border-t border-slate-100 w-full flex items-center justify-between text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
      >
        <span>{actionText}</span>
        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
      </button>
    </div>
  );
};

export default DashboardCard;
