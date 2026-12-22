import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  User, 
  Mail, 
  Phone, 
  Calendar, 
  ShieldCheck, 
  CheckCircle2, 
  Sparkles, 
  RefreshCw,
  Bot,
  Activity,
  FileText,
  Stethoscope,
  Building,
  HeartPulse
} from 'lucide-react';
import { authAPI } from '../services/api';
import Alert from '../components/Alert';

export const DashboardPlaceholder = () => {
  const { user } = useAuth();
  const [testResult, setTestResult] = useState(null);
  const [loadingTest, setLoadingTest] = useState(false);

  const handleTestProtectedEndpoint = async () => {
    setLoadingTest(true);
    try {
      const data = await authAPI.getCurrentUser();
      setTestResult({
        type: 'success',
        message: `Successfully validated protected route /auth/me for ID: ${data.id} (${data.email})`
      });
    } catch (err) {
      setTestResult({
        type: 'error',
        message: `Protected route check failed: ${err.message}`
      });
    } finally {
      setLoadingTest(false);
    }
  };

  const previewCards = [
    { title: "AI Healthcare Assistant", icon: <Bot className="w-5 h-5 text-emerald-600" />, desc: "Milestone 3" },
    { title: "Symptom Analysis", icon: <Activity className="w-5 h-5 text-teal-600" />, desc: "Milestone 4" },
    { title: "Medical Report OCR", icon: <FileText className="w-5 h-5 text-sky-600" />, desc: "Milestone 5" },
    { title: "Doctor Recommendations", icon: <Stethoscope className="w-5 h-5 text-indigo-600" />, desc: "Milestone 6" },
    { title: "Hospital Search", icon: <Building className="w-5 h-5 text-purple-600" />, desc: "Milestone 6" },
    { title: "Surgery Care Companion", icon: <HeartPulse className="w-5 h-5 text-rose-600" />, desc: "Milestone 8" },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Welcome & Milestone Badge */}
      <div className="bg-gradient-to-r from-emerald-600 to-teal-700 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-emerald-700/20 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-semibold mb-3">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200" />
            <span>Milestone 1 Completed: Auth & Setup</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            Welcome, {user?.name || 'Patient'}!
          </h1>
          <p className="text-emerald-100 text-sm mt-1 max-w-xl">
            You are securely authenticated. Your JWT session is active and verified by the FastAPI backend.
          </p>
        </div>

        <button
          onClick={handleTestProtectedEndpoint}
          disabled={loadingTest}
          className="px-4 py-2.5 bg-white text-emerald-800 hover:bg-emerald-50 rounded-xl font-semibold text-xs shadow-md transition-all flex items-center gap-2 self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingTest ? 'animate-spin' : ''}`} />
          Verify Protected /auth/me API
        </button>
      </div>

      {testResult && (
        <Alert
          type={testResult.type}
          message={testResult.message}
          onClose={() => setTestResult(null)}
        />
      )}

      {/* Patient Profile Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <h2 className="text-lg font-bold text-slate-800">
            Authenticated Patient Profile
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 flex items-center gap-1.5 mb-1">
              <User className="w-3.5 h-3.5 text-slate-400" />
              Full Name
            </div>
            <p className="font-semibold text-slate-800 text-sm">{user?.name || 'N/A'}</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 flex items-center gap-1.5 mb-1">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              Email Address
            </div>
            <p className="font-semibold text-slate-800 text-sm truncate">{user?.email || 'N/A'}</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 flex items-center gap-1.5 mb-1">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Age / Gender
            </div>
            <p className="font-semibold text-slate-800 text-sm">
              {user?.age ? `${user.age} yrs` : 'Not specified'} • {user?.gender || 'N/A'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500 flex items-center gap-1.5 mb-1">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              Contact Phone
            </div>
            <p className="font-semibold text-slate-800 text-sm">{user?.phone || 'Not provided'}</p>
          </div>
        </div>
      </div>

      {/* Roadmap / Coming Next in Milestone 2 */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-4 h-4 text-emerald-600" />
          <h2 className="text-lg font-bold text-slate-800">
            Upcoming Modules Pipeline
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {previewCards.map((card, i) => (
            <div
              key={i}
              className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                  {card.icon}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-800 text-sm">{card.title}</h3>
                  <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md inline-block mt-0.5">
                    {card.desc}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DashboardPlaceholder;
