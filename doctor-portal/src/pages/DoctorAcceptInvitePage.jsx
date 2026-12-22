import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Stethoscope,
  Lock,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  User,
  Hospital,
  MapPin,
  FileCheck,
  ArrowRight,
  Phone,
  Clock,
  Sparkles
} from 'lucide-react';
import { useDoctorAuth } from '../context/DoctorAuthContext';
import { doctorAuthAPI } from '../services/api';
import Alert from '../components/Alert';

export const DoctorAcceptInvitePage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const { acceptInvite } = useDoctorAuth();

  const [validating, setValidating] = useState(true);
  const [inviteData, setInviteData] = useState(null);
  const [tokenError, setTokenError] = useState('');

  // Form State
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [qualification, setQualification] = useState('');
  const [experience, setExperience] = useState(5);
  const [consultationFee, setConsultationFee] = useState(600);
  const [about, setAbout] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Validate Token on Mount
  useEffect(() => {
    const validate = async () => {
      if (!token) {
        setTokenError('Missing invitation token. Please check your invitation link.');
        setValidating(false);
        return;
      }

      try {
        const data = await doctorAuthAPI.validateInvite(token);
        setInviteData(data);
        if (data.qualification) setQualification(data.qualification);
      } catch (err) {
        const msg = err.response?.data?.detail || 'This invitation is invalid or has expired.';
        setTokenError(msg);
      } finally {
        setValidating(false);
      }
    };

    validate();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match. Please verify your entries.');
      return;
    }

    setSubmitting(true);
    try {
      await acceptInvite(token, {
        password,
        confirm_password: confirmPassword,
        phone: phone.trim() || undefined,
        license_number: licenseNumber.trim() || undefined,
        qualification: qualification.trim() || undefined,
        experience: Number(experience) || 0,
        consultation_fee: Number(consultationFee) || 500,
        about: about.trim() || undefined
      });

      // Redirect immediately to Doctor Dashboard
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg = err.response?.data?.detail || 'Failed to activate doctor account. Please try again.';
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (validating) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-slate-900 to-teal-950 flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-2xl bg-indigo-600 animate-spin flex items-center justify-center text-white font-bold text-xl mb-4">
          🩺
        </div>
        <p className="text-sm font-semibold text-indigo-200">
          Validating your clinical invitation token...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-slate-900 to-teal-950 p-4 sm:p-6 lg:p-8 flex flex-col justify-between">
      {/* Header */}
      <div className="max-w-2xl mx-auto w-full text-center mb-6 pt-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-teal-400 text-white flex items-center justify-center mx-auto shadow-xl shadow-indigo-500/25 mb-3">
          <Stethoscope className="w-8 h-8" />
        </div>
        <div className="flex items-center justify-center gap-2">
          <h1 className="text-2xl font-black text-white tracking-tight">
            HealthSync
          </h1>
          <span className="text-[11px] bg-teal-500/30 text-teal-200 border border-teal-400/30 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
            Physician Onboarding
          </span>
        </div>
        <p className="text-xs text-indigo-200/80 mt-1">
          Activate Your Verified Doctor Workspace Account
        </p>
      </div>

      {/* Main Container */}
      <div className="max-w-2xl mx-auto w-full bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 space-y-6">
        {tokenError ? (
          <div className="text-center py-8 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">
              Invitation Link Invalid or Expired
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              {tokenError}
            </p>
            <div className="pt-4">
              <Link
                to="/login"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors inline-flex items-center gap-2"
              >
                <span>Return to Doctor Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div>
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-md uppercase tracking-wider">
                Authorized Invitation
              </span>
              <h2 className="text-xl font-bold text-slate-900 mt-2">
                Welcome to HealthSync, {inviteData?.doctor_name}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                You have been invited to join the HealthSync practitioner network. Complete your profile and create a secure password to activate your account.
              </p>
            </div>

            {/* Invited Overview Pill */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-teal-50 to-slate-50 border border-indigo-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Invited Email
                </span>
                <span className="font-semibold text-slate-800 truncate block">
                  {inviteData?.doctor_email}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Clinical Specialty
                </span>
                <span className="font-semibold text-indigo-700 block">
                  {inviteData?.specialization || 'General Physician'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Affiliated Facility
                </span>
                <span className="font-semibold text-slate-800 block">
                  {inviteData?.hospital || 'HealthSync Partner Clinic'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Practice Location
                </span>
                <span className="font-semibold text-slate-800 block">
                  {inviteData?.location || 'Bengaluru'}
                </span>
              </div>
            </div>

            {submitError && (
              <Alert
                type="error"
                title="Activation Error"
                message={submitError}
                onClose={() => setSubmitError('')}
              />
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 pt-1 border-t border-slate-100">
                1. Security Credentials
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Create Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min. 8 characters"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 pt-3 border-t border-slate-100">
                2. Professional Clinical Details
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Contact Phone
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98450 12345"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Medical License / Council No.
                  </label>
                  <div className="relative">
                    <FileCheck className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="e.g. KMC-104829"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Degrees / Qualifications
                  </label>
                  <input
                    type="text"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="e.g. MBBS, MD (Medicine)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Years of Practice
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={70}
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Consultation Fee (₹ INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={consultationFee}
                    onChange={(e) => setConsultationFee(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Professional Bio / Clinical Focus
                </label>
                <textarea
                  rows={2}
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  placeholder="Summarize your clinical focus, specialty expertise, and patient approach..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-indigo-600/25 transition-all flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <span>Activating Account...</span>
                  ) : (
                    <>
                      <span>Complete Registration & Open Dashboard</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="text-center text-xs text-indigo-200/60 max-w-md mx-auto pt-4">
        <p>HealthSync Physician Network • Protected by Encrypted JWT Credentials</p>
      </div>
    </div>
  );
};

export default DoctorAcceptInvitePage;
