import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Stethoscope,
  Lock,
  Mail,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  ArrowRight,
  UserCheck,
  KeyRound,
  ExternalLink
} from 'lucide-react';
import { useDoctorAuth } from '../context/DoctorAuthContext';
import { doctorAuthAPI } from '../services/api';
import Alert from '../components/Alert';

export const DoctorLoginPage = () => {
  const { login } = useDoctorAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Admin Invite Creator Modal / Drawer for easy local evaluation
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteSpec, setInviteSpec] = useState('Cardiologist');
  const [inviteHospital, setInviteHospital] = useState('Apollo Hospitals Bannerghatta');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState('');

  const from = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err.response?.data?.detail || 'Invalid doctor credentials. Please verify your email and password.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoFill = () => {
    setEmail('dr.vikram@healthsync.io');
    setPassword('DoctorSync2026!');
    setError('');
    setInfo('Loaded demo physician credentials: Dr. Vikram Rao, MD');
  };

  const handleCreateTestInvite = async (e) => {
    e.preventDefault();
    setInviteLoading(true);
    try {
      const res = await doctorAuthAPI.createInvite({
        email: inviteEmail.trim(),
        name: inviteName.trim(),
        specialization: inviteSpec,
        hospital: inviteHospital,
        location: 'Bengaluru'
      });
      setGeneratedInviteUrl(res.invitation_url);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to generate invitation.');
    } finally {
      setInviteLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-slate-900 to-teal-950 flex flex-col justify-between p-4 sm:p-6 lg:p-8">
      {/* Top Banner */}
      <div className="max-w-md mx-auto w-full text-center mb-6 pt-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-teal-400 text-white flex items-center justify-center mx-auto shadow-xl shadow-indigo-500/25 mb-3">
          <Stethoscope className="w-8 h-8" />
        </div>
        <div className="flex items-center justify-center gap-2">
          <h1 className="text-2xl font-black text-white tracking-tight">
            HealthSync
          </h1>
          <span className="text-[11px] bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
            Doctor Portal
          </span>
        </div>
        <p className="text-xs text-indigo-200/80 mt-1">
          Authorized Healthcare Practitioner Sign In
        </p>
      </div>

      {/* Main Card */}
      <div className="max-w-md mx-auto w-full bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Sign in to Doctor Portal
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Access your practice dashboard, verified credentials, and clinical schedules.
          </p>
        </div>

        {error && (
          <Alert
            type="error"
            title="Authentication Failed"
            message={error}
            onClose={() => setError('')}
          />
        )}

        {info && (
          <Alert
            type="info"
            title="Notice"
            message={info}
            onClose={() => setInfo('')}
          />
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Doctor Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dr.name@hospital.org"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Account Password
              </label>
              <button
                type="button"
                onClick={() => alert('Password reset will be available through hospital administrator.')}
                className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-indigo-600/25 transition-all flex items-center justify-center gap-2"
          >
            {loading ? (
              <span>Authenticating...</span>
            ) : (
              <>
                <span>Sign In to Doctor Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Quick Demo Physician Fill */}
        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleDemoFill}
            className="w-full py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200 text-indigo-800 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-indigo-600" />
              <span>Use Demo Doctor (Dr. Vikram Rao)</span>
            </div>
            <span className="text-[10px] bg-white text-indigo-700 px-2 py-0.5 rounded font-bold">
              1-Click Fill
            </span>
          </button>
        </div>

        {/* Invitation Onboarding Link & Admin Testing Drawer */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
              <span>Have an invitation link?</span>
            </span>
            <button
              type="button"
              onClick={() => setShowInviteModal(!showInviteModal)}
              className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline"
            >
              {showInviteModal ? 'Hide Admin Tool' : 'Admin: Create Invite'}
            </button>
          </div>
          <p className="text-[11px] text-slate-500 leading-snug">
            Doctors cannot self-register. You must be invited by HealthSync Administration. Open your email invitation or accept link.
          </p>
        </div>

        {/* Collapsible Admin Testing Drawer */}
        {showInviteModal && (
          <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-indigo-900 uppercase tracking-wider text-[11px]">
                Admin Tool: Generate Test Doctor Invite
              </h4>
              <span className="text-[10px] bg-indigo-200 text-indigo-800 px-1.5 py-0.5 rounded font-bold">
                M7 Dev Helper
              </span>
            </div>
            <form onSubmit={handleCreateTestInvite} className="space-y-2">
              <div>
                <input
                  type="email"
                  required
                  placeholder="Doctor Email (e.g. dr.anita@clinic.com)"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <input
                  type="text"
                  required
                  placeholder="Doctor Name (e.g. Dr. Anita Roy, MD)"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Specialty (e.g. Cardiologist)"
                  value={inviteSpec}
                  onChange={(e) => setInviteSpec(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs"
                />
                <input
                  type="text"
                  placeholder="Hospital"
                  value={inviteHospital}
                  onChange={(e) => setInviteHospital(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={inviteLoading}
                className="w-full py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg font-bold text-xs shadow-sm transition-colors"
              >
                {inviteLoading ? 'Generating...' : 'Generate Invitation Token & Link'}
              </button>
            </form>

            {generatedInviteUrl && (
              <div className="p-2.5 bg-white rounded-xl border border-indigo-300 space-y-1">
                <span className="font-bold text-indigo-900 block text-[11px]">
                  ✅ Invitation Link Generated:
                </span>
                <input
                  type="text"
                  readOnly
                  value={generatedInviteUrl}
                  className="w-full bg-slate-50 text-[11px] p-1.5 rounded border border-slate-200 select-all font-mono"
                />
                <a
                  href={generatedInviteUrl}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline pt-1"
                >
                  <span>Open Acceptance Page in Browser</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Disclaimer */}
      <div className="text-center text-xs text-indigo-200/60 max-w-md mx-auto pt-4">
        <p className="flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
          <span>HealthSync Clinical Security: 256-bit encrypted authentication.</span>
        </p>
      </div>
    </div>
  );
};

export default DoctorLoginPage;
