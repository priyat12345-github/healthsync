import React from 'react';
import { Activity, Flame, ShieldAlert } from 'lucide-react';

export const HealthChart = ({ data = [], height = 220 }) => {
  if (!data || data.length === 0) {
    return (
      <div className="h-48 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 p-6 text-center">
        <Activity className="w-8 h-8 text-slate-300 mb-2" />
        <p className="text-sm font-semibold text-slate-700">No Post-Surgery Vitals Recorded Yet</p>
        <p className="text-xs text-slate-400 mt-1">Log your first daily recovery check-in to generate trend visualizations.</p>
      </div>
    );
  }

  // Calculate coordinates for SVG
  const width = 600;
  const padding = 40;
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;

  // Max pain score is 10
  const maxScore = 10;
  const points = data.map((item, index) => {
    const x = padding + (index / Math.max(data.length - 1, 1)) * innerWidth;
    const y = height - padding - (item.pain_level / maxScore) * innerHeight;
    return { x, y, ...item };
  });

  const pathD = points.reduce((acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`, '');
  const areaD = points.length > 0 
    ? `${pathD} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`
    : '';

  return (
    <div className="space-y-4">
      <div className="w-full overflow-x-auto">
        <svg 
          viewBox={`0 0 ${width} ${height}`} 
          className="w-full h-auto max-h-[260px] overflow-visible"
        >
          <defs>
            <linearGradient id="painGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {[0, 2.5, 5, 7.5, 10].map((val) => {
            const y = height - padding - (val / 10) * innerHeight;
            return (
              <g key={val}>
                <line 
                  x1={padding} 
                  y1={y} 
                  x2={width - padding} 
                  y2={y} 
                  stroke="#f1f5f9" 
                  strokeWidth="1" 
                  strokeDasharray="4 4" 
                />
                <text 
                  x={padding - 10} 
                  y={y + 4} 
                  fontSize="10" 
                  textAnchor="end" 
                  fill="#94a3b8"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Area fill */}
          {areaD && <path d={areaD} fill="url(#painGradient)" />}

          {/* Line stroke */}
          {pathD && (
            <path 
              d={pathD} 
              fill="none" 
              stroke="#059669" 
              strokeWidth="3" 
              strokeLinecap="round" 
              strokeLinejoin="round" 
            />
          )}

          {/* Data Points */}
          {points.map((p, i) => (
            <g key={i} className="group cursor-pointer">
              <circle 
                cx={p.x} 
                cy={p.y} 
                r="5" 
                fill="#ffffff" 
                stroke={p.pain_level >= 7 ? '#ef4444' : p.pain_level >= 4 ? '#f59e0b' : '#059669'} 
                strokeWidth="2.5" 
                className="transition-transform hover:scale-125"
              />
              <text 
                x={p.x} 
                y={height - padding + 18} 
                fontSize="10" 
                textAnchor="middle" 
                fill="#64748b"
              >
                Day {i + 1}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Legend & Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-center">
          <span className="text-[11px] text-slate-500 block">Initial Pain</span>
          <span className="text-base font-bold text-slate-800">{data[0]?.pain_level ?? '-'}/10</span>
        </div>
        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-center">
          <span className="text-[11px] text-slate-500 block">Current Pain</span>
          <span className="text-base font-bold text-emerald-600">{data[data.length - 1]?.pain_level ?? '-'}/10</span>
        </div>
        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-center">
          <span className="text-[11px] text-slate-500 block">Latest Temp</span>
          <span className="text-base font-bold text-slate-800">{data[data.length - 1]?.temperature ?? '-'}°F</span>
        </div>
        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-center">
          <span className="text-[11px] text-slate-500 block">Total Logs</span>
          <span className="text-base font-bold text-indigo-600">{data.length} check-ins</span>
        </div>
      </div>
    </div>
  );
};

export default HealthChart;
