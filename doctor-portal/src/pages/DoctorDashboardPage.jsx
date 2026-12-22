import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Stethoscope,
  Hospital,
  MapPin,
  Calendar,
  Clock,
  UserCheck,
  ShieldCheck,
  ChevronRight,
  Sparkles,
  Phone,
  Award,
  CheckCircle2,
  AlertCircle,
  Check,
  X,
  Mail,
  ArrowRight,
  Users,
  BarChart3,
  TrendingUp,
  Activity
} from 'lucide-react';
import DoctorLayout from '../components/DoctorLayout';
import { useDoctorAuth } from '../context/DoctorAuthContext';
import { doctorAuthAPI, doctorSurgeryCareAPI, doctorAnalyticsAPI } from '../services/api';
import Alert from '../components/Alert';

export const DoctorDashboardPage = () => {
  const { doctor } = useDoctorAuth();
  const [stats, setStats] = useState({
    pending_requests: 0,
    upcoming_appointments: 0,
    completed_appointments: 0,
    rejected_appointments: 0,
    total_appointments: 0
  });
  const [surgeryStats, setSurgeryStats] = useState({
    pre_surgery_reviews: 0,
    post_surgery_patients: 0,
    unread_messages: 0
  });
  const [pendingAppts, setPendingAppts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState({ type: '', text: '' });
  const [processingId, setProcessingId] = useState(null);
  const [analytics, setAnalytics] = useState(null);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [statsData, apptList, surgData, analyticsData] = await Promise.all([
        doctorAuthAPI.getAppointmentStats(),
        doctorAuthAPI.listAppointments('PENDING'),
        doctorSurgeryCareAPI.getStats().catch(() => ({ pre_surgery_reviews: 0, post_surgery_patients: 0, unread_messages: 0 })),
        doctorAnalyticsAPI.getDoctorAnalytics().catch(() => null)
      ]);
      setStats(statsData);
      setPendingAppts(apptList);
      setSurgeryStats(surgData);
      setAnalytics(analyticsData);
    } catch (err) {
      console.error('Failed to load doctor dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAccept = async (id) => {
    setProcessingId(id);
    setActionMsg({ type: '', text: '' });
    try {
      await doctorAuthAPI.acceptAppointment(id);
      setActionMsg({ type: 'success', text: 'Appointment accepted and scheduled!' });
      await loadDashboardData();
      setTimeout(() => setActionMsg({ type: '', text: '' }), 4000);
    } catch (err) {
      setActionMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Slot conflict: Time slot is no longer available.'
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleQuickReject = async (id) => {
    setProcessingId(id);
    setActionMsg({ type: '', text: '' });
    try {
      await doctorAuthAPI.rejectAppointment(id, 'Unavailable at requested time. Please reschedule.');
      setActionMsg({ type: 'info', text: 'Appointment request rejected.' });
      await loadDashboardData();
      setTimeout(() => setActionMsg({ type: '', text: '' }), 4000);
    } catch (err) {
      setActionMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to reject appointment.'
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <DoctorLayout
      title="Doctor Workspace"
      subtitle={`Welcome, ${doctor?.name || 'Doctor'}`}
    >
      <div className="space-y-6">
        {/* Welcome Callout Banner */}
        <div className="bg-gradient-to-r from-indigo-700 via-indigo-800 to-teal-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-indigo-950/20 relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wider">
                HealthSync Verified Physician
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-xs font-semibold flex items-center gap-1 border border-emerald-400/30">
                <CheckCircle2 className="w-3 h-3" />
                Active Account
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-2">
              Welcome, {doctor?.name || 'Doctor'}
            </h2>
            <p className="text-indigo-100 text-xs sm:text-sm max-w-2xl mt-1.5 leading-relaxed">
              Your clinical practice workspace is live. You are affiliated with{' '}
              <strong>{doctor?.hospital || 'HealthSync Partner Clinic'}</strong> ({doctor?.location || 'Bengaluru'}). 
              Review incoming patient appointment requests below or manage schedules.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                to="/appointments"
                className="px-4 py-2 bg-white text-indigo-900 rounded-xl text-xs font-bold shadow-sm hover:bg-indigo-50 transition-colors inline-flex items-center gap-1.5"
              >
                <span>Manage All Appointments</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/profile"
                className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 border border-white/20"
              >
                <span>Edit Profile</span>
              </Link>
            </div>
          </div>

          <div className="absolute right-6 -bottom-6 opacity-10 pointer-events-none">
            <Stethoscope className="w-64 h-64 text-white" />
          </div>
        </div>

        {/* Global Feedback Alert */}
        {actionMsg.text && (
          <Alert
            type={actionMsg.type === 'error' ? 'error' : actionMsg.type === 'success' ? 'success' : 'info'}
            title={actionMsg.type === 'error' ? 'Notice' : 'Update'}
            message={actionMsg.text}
            onClose={() => setActionMsg({ type: '', text: '' })}
          />
        )}

        {/* Dynamic Practice Overview Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            to="/appointments"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2 hover:border-amber-300 transition-colors group"
          >
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600">Pending Requests</span>
              <AlertCircle className="w-4 h-4 text-amber-500" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 group-hover:text-amber-600 transition-colors">
              {stats.pending_requests}
            </h3>
            <p className="text-xs text-slate-500 flex items-center justify-between">
              <span>Awaiting your confirmation</span>
              <ChevronRight className="w-3 h-3 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </p>
          </Link>

          <Link
            to="/appointments"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2 hover:border-emerald-300 transition-colors group"
          >
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Upcoming OPD</span>
              <Calendar className="w-4 h-4 text-emerald-600" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 group-hover:text-emerald-600 transition-colors">
              {stats.upcoming_appointments}
            </h3>
            <p className="text-xs text-slate-500 flex items-center justify-between">
              <span>Scheduled consultations</span>
              <ChevronRight className="w-3 h-3 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </p>
          </Link>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-bold uppercase tracking-wider">Completed Visits</span>
              <CheckCircle2 className="w-4 h-4 text-indigo-600" />
            </div>
            <h3 className="text-2xl font-black text-slate-900">
              {stats.completed_appointments}
            </h3>
            <p className="text-xs text-slate-500">
              Finished patient consultations
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-bold uppercase tracking-wider">Consultation Fee</span>
              <Clock className="w-4 h-4 text-indigo-600" />
            </div>
            <h3 className="text-2xl font-black text-slate-900">
              ₹{doctor?.consultation_fee || 600}
            </h3>
            <p className="text-xs text-slate-500">
              Per consultation slot
            </p>
          </div>
        </div>

        {/* Milestone 9: Surgery Care & Post-Op Monitoring Summary Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6 border border-indigo-900/50">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Milestone 9 Active
              </span>
              <span className="text-[10px] text-slate-300">Surgical Clinical Workstation</span>
            </div>
            <h3 className="text-xl font-bold tracking-tight">Surgery Care & Post-Op Monitoring</h3>
            <p className="text-xs text-indigo-200/80 max-w-xl leading-relaxed">
              Verify pre-operative checklists, approve surgical readiness, track patient wound recovery updates, and communicate via private 1-on-1 channels.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-4 bg-white/10 px-4 py-2.5 rounded-2xl border border-white/10 text-xs">
              <div className="text-center">
                <span className="block text-lg font-black text-amber-300">{surgeryStats.pre_surgery_reviews}</span>
                <span className="text-[10px] text-slate-300 uppercase">Pre-Op Reviews</span>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center">
                <span className="block text-lg font-black text-emerald-300">{surgeryStats.post_surgery_patients}</span>
                <span className="text-[10px] text-slate-300 uppercase">Post-Op Active</span>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center">
                <span className="block text-lg font-black text-rose-300">{surgeryStats.unread_messages}</span>
                <span className="text-[10px] text-slate-300 uppercase">Unread Msgs</span>
              </div>
            </div>

            <Link
              to="/surgery-care"
              className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2 shrink-0"
            >
              <span>Open Surgery Care</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Milestone 10: Clinical Practice Analytics Overview */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">Clinical Practice Analytics</h3>
              <span className="text-[10px] bg-indigo-100 text-indigo-700 font-extrabold px-2 py-0.5 rounded-full uppercase">
                Real-Time MongoDB Metrics
              </span>
            </div>
            <span className="text-xs text-slate-400">
              Aggregated physician practice data
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100/80">
              <div className="flex items-center justify-between text-indigo-600 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider">Unique Patients</span>
                <Users className="w-4 h-4" />
              </div>
              <span className="text-2xl font-black text-slate-900">
                {analytics?.totalPatients ?? '–'}
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">Patients on your clinical registry</p>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100/80">
              <div className="flex items-center justify-between text-emerald-600 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider">Acceptance Rate</span>
                <TrendingUp className="w-4 h-4" />
              </div>
              <span className="text-2xl font-black text-slate-900">
                {analytics ? `${analytics.responseRatePercentage}%` : '–'}
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">Request response ratio</p>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-100/80">
              <div className="flex items-center justify-between text-amber-600 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider">Total Consults</span>
                <Calendar className="w-4 h-4" />
              </div>
              <span className="text-2xl font-black text-slate-900">
                {analytics?.totalAppointments ?? '–'}
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {analytics?.appointmentsByStatus?.accepted || 0} accepted • {analytics?.appointmentsByStatus?.pending || 0} pending
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-100/80">
              <div className="flex items-center justify-between text-teal-600 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider">Care Monitoring</span>
                <Activity className="w-4 h-4" />
              </div>
              <span className="text-2xl font-black text-slate-900">
                {analytics?.activeSurgeryCareRecords ?? '–'}
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">Active surgical care plans</p>
            </div>
          </div>
        </div>

        {/* Practice Details & Live Appointments Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Practice Schedule Summary */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                <span>Consultation Schedule</span>
              </h4>
              <Link to="/profile" className="text-xs text-indigo-600 font-bold hover:underline">
                Edit
              </Link>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-400 font-semibold block uppercase text-[10px]">
                  Available Days
                </span>
                <span className="font-bold text-slate-800 text-sm">
                  {doctor?.available_days?.join(', ') || 'Monday, Wednesday, Friday'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 font-semibold block uppercase text-[10px]">
                  Clinical Hours
                </span>
                <span className="font-semibold text-slate-700">
                  {doctor?.available_time || '09:00 AM - 01:00 PM'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 font-semibold block uppercase text-[10px]">
                  Direct Contact Desk
                </span>
                <span className="font-semibold text-slate-700 flex items-center gap-1.5 mt-0.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{doctor?.phone || 'Not specified'}</span>
                </span>
              </div>

              {doctor?.about && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-slate-400 font-semibold block uppercase text-[10px] mb-1">
                    Bio Summary
                  </span>
                  <p className="text-slate-600 leading-relaxed italic line-clamp-3">
                    "{doctor.about}"
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Pending Appointment Requests Live Table (Milestone 8) */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  <h4 className="text-sm font-bold text-slate-900">Pending Consultation Requests</h4>
                </div>
                <Link
                  to="/appointments"
                  className="text-xs text-indigo-600 font-bold hover:underline inline-flex items-center gap-1"
                >
                  <span>View All ({stats.total_appointments})</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              {loading ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Loading appointment requests...
                </div>
              ) : pendingAppts.length === 0 ? (
                <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <h5 className="text-sm font-bold text-slate-800">
                    All caught up!
                  </h5>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    You have no pending appointment requests waiting for review. You can check your upcoming schedule in the appointments tab.
                  </p>
                  <div className="pt-2">
                    <Link
                      to="/appointments"
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Open Appointments Hub &rarr;
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingAppts.slice(0, 3).map((appt) => (
                    <div
                      key={appt.id}
                      className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">
                            {appt.patient_name || appt.patientName || 'Patient'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            PENDING
                          </span>
                        </div>
                        <div className="text-slate-500 flex items-center gap-3 text-[11px]">
                          <span className="flex items-center gap-1 font-semibold text-slate-700">
                            <Calendar className="w-3 h-3 text-indigo-600" />
                            {appt.date || appt.appointmentDate}
                          </span>
                          <span className="flex items-center gap-1 font-semibold text-slate-700">
                            <Clock className="w-3 h-3 text-indigo-600" />
                            {appt.time || appt.appointmentTime}
                          </span>
                        </div>
                        <p className="text-slate-600 italic text-[11px] line-clamp-1">
                          "{appt.reason}"
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickAccept(appt.id)}
                          disabled={processingId === appt.id}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-sm shadow-emerald-600/30 flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickReject(appt.id)}
                          disabled={processingId === appt.id}
                          className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-lg font-bold text-xs flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}

                  {pendingAppts.length > 3 && (
                    <div className="text-center pt-2">
                      <Link
                        to="/appointments"
                        className="text-xs font-bold text-indigo-600 hover:underline"
                      >
                        + {pendingAppts.length - 3} more pending requests waiting in Appointments Hub &rarr;
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-600" />
                <span>HealthSync Doctor Network • Verified Provider</span>
              </span>
              <span>Milestone 8 Active</span>
            </div>
          </div>
        </div>
      </div>
    </DoctorLayout>
  );
};

export default DoctorDashboardPage;
