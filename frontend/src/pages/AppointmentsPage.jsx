import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getLocalDateStr, validateFutureDate } from '../utils/dateValidation';
import {
  Calendar,
  Clock,
  MapPin,
  Building2,
  Stethoscope,
  CheckCircle2,
  AlertCircle,
  XCircle,
  RefreshCw,
  Plus,
  Info,
  AlertTriangle,
  ArrowRight,
  Activity,
  FileText,
  MessageSquare,
  Phone,
  Mail,
  X
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { appointmentAPI, doctorAPI } from '../services/api';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';

export const AppointmentsPage = () => {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeTab, setActiveTab] = useState('ALL');
  const [cancellingId, setCancellingId] = useState(null);
  const [selectedApptDetails, setSelectedApptDetails] = useState(null);

  // Surgery Booking Modal State
  const [showSurgeryModal, setShowSurgeryModal] = useState(false);
  const [availableDoctors, setAvailableDoctors] = useState([]);
  const [surgeryDocId, setSurgeryDocId] = useState('');
  const [surgeryName, setSurgeryName] = useState('Coronary Angioplasty');
  const [customSurgery, setCustomSurgery] = useState('');
  const [surgeryDate, setSurgeryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });
  const [surgeryTime, setSurgeryTime] = useState('10:00 AM');
  const [surgeryReason, setSurgeryReason] = useState('');
  const [submittingSurgery, setSubmittingSurgery] = useState(false);


  useEffect(() => {
    loadAppointments();
    loadDoctors();
  }, []);

  const loadDoctors = async () => {
    try {
      const data = await doctorAPI.getDoctors();
      const list = data?.doctors || (Array.isArray(data) ? data : []);
      setAvailableDoctors(list);
      if (list.length > 0) {
        setSurgeryDocId(list[0].id || list[0]._id);
      }
    } catch (err) {
      console.error('Error fetching doctors for surgery booking:', err);
    }
  };

  const loadAppointments = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await appointmentAPI.listAppointments();
      setAppointments(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load your appointments.');
    } finally {
      setLoading(false);
    }
  };

  const handleBookSurgery = async (e) => {
    e.preventDefault();
    if (!surgeryDocId) {
      setError('Please select a surgeon.');
      return;
    }
    const dateErr = validateFutureDate(surgeryDate, 'surgery', 365, surgeryTime);
    if (dateErr) {
      setError(dateErr);
      return;
    }
    const finalSurgery = surgeryName === 'Other / Custom Procedure' ? customSurgery.trim() : surgeryName;
    if (!finalSurgery) {
      setError('Please specify the surgical procedure name.');
      return;
    }

    try {
      setSubmittingSurgery(true);
      setError('');
      const chosenDoc = availableDoctors.find((d) => (d.id || d._id) === surgeryDocId);
      const compositeReason = `[SURGERY: ${finalSurgery}] ${surgeryReason.trim() || 'Scheduled surgical procedure and pre-operative clinical evaluation.'}`;

      await appointmentAPI.bookAppointment({
        doctorId: surgeryDocId,
        date: surgeryDate,
        time: surgeryTime,
        reason: compositeReason,
        hospitalId: chosenDoc?.hospital_id || chosenDoc?.hospitalId,
      });

      setShowSurgeryModal(false);
      setSurgeryReason('');
      setSuccess(`Surgery request for "${finalSurgery}" submitted to Dr. ${chosenDoc?.name || 'the surgeon'}! Awaiting review and confirmation.`);
      await loadAppointments();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to request surgery appointment.');
    } finally {
      setSubmittingSurgery(false);
    }
  };


  const handleCancelAppointment = async (id, doctorName) => {
    if (!window.confirm(`Are you sure you want to cancel your appointment request with ${doctorName || 'the doctor'}?`)) {
      return;
    }
    setCancellingId(id);
    setError('');
    setSuccess('');
    try {
      await appointmentAPI.cancelAppointment(id);
      setSuccess('Appointment request has been cancelled.');
      await loadAppointments();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to cancel appointment. Please try again.');
    } finally {
      setCancellingId(null);
    }
  };

  const getStatusBadge = (status) => {
    const s = String(status || '').toUpperCase();
    switch (s) {
      case 'ACCEPTED':
      case 'CONFIRMED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            ACCEPTED
          </span>
        );
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
            PENDING REVIEW
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
            <XCircle className="w-3.5 h-3.5 text-rose-600" />
            REJECTED
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
            CANCELLED
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
            COMPLETED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
            {status}
          </span>
        );
    }
  };

  const filteredAppointments = appointments.filter((appt) => {
    const s = String(appt.status || '').toUpperCase();
    if (activeTab === 'ALL') return true;
    if (activeTab === 'PENDING') return s === 'PENDING';
    if (activeTab === 'UPCOMING') return s === 'ACCEPTED' || s === 'CONFIRMED';
    if (activeTab === 'COMPLETED') return s === 'COMPLETED';
    if (activeTab === 'REJECTED') return s === 'REJECTED';
    if (activeTab === 'CANCELLED') return s === 'CANCELLED';
    return true;
  });

  const counts = {
    all: appointments.length,
    pending: appointments.filter(a => String(a.status || '').toUpperCase() === 'PENDING').length,
    upcoming: appointments.filter(a => ['ACCEPTED', 'CONFIRMED'].includes(String(a.status || '').toUpperCase())).length,
    completed: appointments.filter(a => String(a.status || '').toUpperCase() === 'COMPLETED').length,
    rejected: appointments.filter(a => String(a.status || '').toUpperCase() === 'REJECTED').length,
    cancelled: appointments.filter(a => String(a.status || '').toUpperCase() === 'CANCELLED').length,
  };

  return (
    <DashboardLayout title="My Appointments" subtitle="Manage your clinical consultation bookings and review requests">
      <div className="space-y-6 max-w-7xl mx-auto">
        {/* Header Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Consultation Schedules</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track doctor confirmation statuses, OPD times, and clinical notes.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={loadAppointments}
              disabled={loading}
              className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              onClick={() => setShowSurgeryModal(true)}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-emerald-600/30 flex items-center gap-2 transition-all"
            >
              <Activity className="w-4 h-4" />
              <span>Book Surgery Appointment</span>
            </button>
            <Link
              to="/doctors-hospitals"
              className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-teal-600/30 flex items-center gap-2 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Request New Appointment</span>
            </Link>
          </div>
        </div>


        {/* Alerts */}
        {success && (
          <Alert
            type="success"
            title="Success"
            message={success}
            onClose={() => setSuccess('')}
          />
        )}
        {error && (
          <Alert
            type="error"
            title="Error"
            message={error}
            onClose={() => setError('')}
          />
        )}

        {/* Tab Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200 text-xs font-semibold">
          {[
            { id: 'ALL', label: 'All Requests', count: counts.all },
            { id: 'PENDING', label: 'Pending', count: counts.pending, alert: counts.pending > 0 },
            { id: 'UPCOMING', label: 'Upcoming (Accepted)', count: counts.upcoming },
            { id: 'COMPLETED', label: 'Completed', count: counts.completed },
            { id: 'REJECTED', label: 'Rejected', count: counts.rejected },
            { id: 'CANCELLED', label: 'Cancelled', count: counts.cancelled }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  activeTab === tab.id
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="py-24 flex items-center justify-center">
            <LoadingSpinner message="Loading your appointments..." />
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center mx-auto text-teal-600">
              <Calendar className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">
                {activeTab === 'ALL'
                  ? 'No appointments found'
                  : `No ${activeTab.toLowerCase()} appointments`}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                {activeTab === 'ALL'
                  ? 'You have not submitted any consultation requests yet. Discover top physicians and request a consultation anytime.'
                  : `You currently have no consultations categorized under "${activeTab.toLowerCase()}".`}
              </p>
            </div>
            <div className="pt-2">
              <Link
                to="/doctors-hospitals"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm shadow-teal-600/30"
              >
                <Stethoscope className="w-4 h-4" />
                <span>Find Doctors & Book</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredAppointments.map((appt) => {
              const statusStr = String(appt.status || '').toUpperCase();
              const canCancel = ['PENDING', 'ACCEPTED', 'CONFIRMED'].includes(statusStr);
              const docName = appt.doctor_name || appt.doctorName || appt.doctor?.name || 'Assigned Physician';
              const specialty = appt.doctor_specialization || appt.doctorSpecialization || appt.doctor?.specialization || 'General Consultation';
              const facility = appt.hospital || appt.hospital_name || appt.doctor?.hospital || 'HealthSync Partner Clinic';
              const rejectionNote = appt.doctor_response || appt.doctorResponse;

              return (
                <div
                  key={appt.id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
                >
                  {/* Card Header with Status Badge */}
                  <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-teal-500 to-indigo-600 text-white flex items-center justify-center font-bold text-base shadow-sm flex-shrink-0">
                        {docName.replace('Dr. ', '').charAt(0)}
                      </div>
                      <div className="overflow-hidden">
                        <h4 className="text-sm font-bold text-slate-900 truncate">{docName}</h4>
                        <p className="text-xs font-semibold text-teal-700 truncate">{specialty}</p>
                      </div>
                    </div>
                    {getStatusBadge(statusStr)}
                  </div>

                  {/* Card Body Details */}
                  <div className="p-5 space-y-3.5 text-xs flex-1">
                    <div className="flex items-start gap-2.5 text-slate-600">
                      <Building2 className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                      <span className="font-medium text-slate-800 leading-snug">{facility}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                        <div>
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">Date</span>
                          <span className="font-bold text-slate-800">{appt.date || appt.appointmentDate}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                        <div>
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">Time</span>
                          <span className="font-bold text-slate-800">{appt.time || appt.appointmentTime}</span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-slate-400 uppercase font-bold">
                          Reason for Visit
                        </span>
                        {(appt.reason?.toLowerCase().includes('surgery') || appt.reason?.toLowerCase().includes('[surgery')) && (
                          <span className="text-[10px] bg-indigo-100 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-md font-bold uppercase tracking-wider flex items-center gap-1">
                            <Activity className="w-3 h-3 text-indigo-600" />
                            <span>Surgical Procedure</span>
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 bg-slate-50/60 p-2.5 rounded-xl border border-slate-100 text-xs leading-relaxed italic">
                        "{appt.reason}"
                      </p>
                    </div>

                    {/* Status Feedback Notes */}
                    {statusStr === 'PENDING' && (
                      <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs space-y-2">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                          <span>Waiting for doctor confirmation. You can already complete your pre-surgery checklist and chat with the doctor.</span>
                        </div>
                        {(appt.reason?.toLowerCase().includes('surgery') || appt.reason?.toLowerCase().includes('[surgery')) && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <Link
                              to="/surgery-care"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-all shadow-sm"
                            >
                              <Activity className="w-3.5 h-3.5 text-teal-400" />
                              <span>Pre-Op Checklist & Preparation</span>
                            </Link>
                            <Link
                              to="/surgery-care"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-bold transition-all shadow-sm"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                              <span>Chat with Doctor</span>
                            </Link>
                          </div>
                        )}
                      </div>
                    )}

                    {statusStr === 'ACCEPTED' && (
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-2.5">
                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                          <span>Your appointment has been accepted and confirmed by the doctor. Please arrive 10 minutes prior to your slot.</span>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Link
                            to="/surgery-care"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm"
                          >
                            <Activity className="w-3.5 h-3.5" />
                            <span>Pre-Surgery Checklist & Readiness</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            to="/surgery-care"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-all shadow-sm"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-teal-400" />
                            <span>Doctor-Patient Chat</span>
                          </Link>
                        </div>
                      </div>
                    )}

                    {statusStr === 'REJECTED' && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[11px] space-y-1">
                        <div className="flex items-center gap-1.5 font-bold">
                          <XCircle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />
                          <span>Appointment Request Rejected</span>
                        </div>
                        {rejectionNote && (
                          <p className="italic text-[11px] text-rose-800">
                            Reason from Doctor: "{rejectionNote}"
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setSelectedApptDetails(appt)}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>About Appointment</span>
                    </button>

                    {canCancel ? (
                      <button
                        type="button"
                        onClick={() => handleCancelAppointment(appt.id, docName)}
                        disabled={cancellingId === appt.id}
                        className="px-3.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors disabled:opacity-50"
                      >
                        {cancellingId === appt.id ? 'Cancelling...' : 'Cancel Request'}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-medium">
                        Reference: {appt.id?.slice(0, 8)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* About This Appointment Modal for Patients */}
        {selectedApptDetails && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-xl w-full border border-slate-200 shadow-2xl p-6 relative space-y-5 animate-in fade-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">About Consultation Appointment</h3>
                    <p className="text-[11px] text-slate-400 font-mono">ID: {selectedApptDetails.id}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedApptDetails(null)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Status Banner */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">Status</span>
                <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                  String(selectedApptDetails.status).toUpperCase() === 'PENDING'
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : ['ACCEPTED', 'CONFIRMED'].includes(String(selectedApptDetails.status).toUpperCase())
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-slate-200 text-slate-800'
                }`}>
                  {String(selectedApptDetails.status).toUpperCase() === 'PENDING' ? '⏳ Awaiting Doctor Confirmation' : selectedApptDetails.status}
                </span>
              </div>

              {/* Attending Doctor */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Attending Physician</span>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-teal-600 text-white font-bold text-sm flex items-center justify-center">
                    {(selectedApptDetails.doctor_name || selectedApptDetails.doctorName || 'D').charAt(0)}
                  </div>
                  <div>
                    <h4 className="font-black text-slate-900 text-sm">
                      {selectedApptDetails.doctor_name || selectedApptDetails.doctorName || 'Doctor'}
                    </h4>
                    <p className="text-xs text-slate-500 font-medium">
                      {selectedApptDetails.doctor_specialization || selectedApptDetails.doctorSpecialization || 'Specialist'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Appointment Schedule & Facility */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Appointment Date</span>
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    <span>{selectedApptDetails.date || selectedApptDetails.appointmentDate}</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Appointment Slot</span>
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    <span>{selectedApptDetails.time || selectedApptDetails.appointmentTime}</span>
                  </div>
                </div>

                <div className="col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Medical Facility / Clinic</span>
                  <div className="flex items-center gap-1.5 font-medium text-slate-800">
                    <Building2 className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                    <span>{selectedApptDetails.hospital || selectedApptDetails.hospital_name || 'HealthSync Partner Clinic'}</span>
                  </div>
                </div>
              </div>

              {/* Clinical Reason */}
              <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-indigo-900 uppercase">Consultation Reason</span>
                  {(selectedApptDetails.reason?.toLowerCase().includes('surgery') || selectedApptDetails.reason?.toLowerCase().includes('[surgery')) && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white">
                      Surgical Procedure
                    </span>
                  )}
                </div>
                <p className="text-slate-800 leading-relaxed font-medium bg-white p-3 rounded-xl border border-indigo-200">
                  {selectedApptDetails.reason}
                </p>
              </div>

              {/* Pre & Post Surgery Shortcuts */}
              <div className="p-4 rounded-2xl bg-slate-900 text-white text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-teal-400 flex items-center gap-1.5">
                    <Activity className="w-4 h-4" />
                    <span>Surgery Care & Post-Op Monitoring</span>
                  </span>
                  <span className="text-[10px] text-slate-400">Milestone 9 Active</span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Complete your pre-surgery checklist, upload wound recovery photos, and chat directly with your doctor.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    to="/surgery-care"
                    onClick={() => setSelectedApptDetails(null)}
                    className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-600 text-slate-950 font-bold text-xs transition-colors flex items-center gap-1.5"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Open Pre & Post Care</span>
                  </Link>
                  <Link
                    to="/surgery-care"
                    onClick={() => setSelectedApptDetails(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors flex items-center gap-1.5 border border-slate-700"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-teal-400" />
                    <span>Doctor-Patient Chat</span>
                  </Link>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedApptDetails(null)}
                  className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Surgery Appointment Booking Modal */}
        {showSurgeryModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[10px] bg-indigo-100 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                    Clinical Booking
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-1">Book Surgery Appointment</h3>
                  <p className="text-xs text-slate-500">Schedule a surgical procedure with an accredited specialist surgeon.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSurgeryModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleBookSurgery} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Attending Surgeon / Specialist *
                  </label>
                  <select
                    required
                    value={surgeryDocId}
                    onChange={(e) => setSurgeryDocId(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-emerald-500"
                  >
                    {availableDoctors.map((doc) => (
                      <option key={doc.id || doc._id} value={doc.id || doc._id}>
                        {doc.name} — {doc.specialization} ({doc.hospital || 'Hospital'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Surgical Procedure *
                  </label>
                  <select
                    value={surgeryName}
                    onChange={(e) => setSurgeryName(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="Coronary Angioplasty">Coronary Angioplasty & Stent Placement (Cardiac)</option>
                    <option value="Coronary Artery Bypass Graft (CABG)">Coronary Artery Bypass Graft (CABG)</option>
                    <option value="Laparoscopic Cholecystectomy">Laparoscopic Cholecystectomy (Gallbladder)</option>
                    <option value="Knee Replacement & Arthroscopy">Knee Replacement / Arthroscopy (Orthopedic)</option>
                    <option value="Appendectomy">Laparoscopic Appendectomy</option>
                    <option value="Inguinal Hernia Repair">Inguinal Hernia Repair</option>
                    <option value="Cataract Surgery">Cataract Phacoemulsification</option>
                    <option value="Other / Custom Procedure">Other / Custom Surgical Procedure...</option>
                  </select>

                  {surgeryName === 'Other / Custom Procedure' && (
                    <input
                      type="text"
                      required
                      value={customSurgery}
                      onChange={(e) => setCustomSurgery(e.target.value)}
                      placeholder="Enter surgical procedure name..."
                      className="mt-2 w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Preferred Surgery Date *
                    </label>
                    <input
                      type="date"
                      required
                      min={getLocalDateStr(0)}
                      max={getLocalDateStr(365)}
                      value={surgeryDate}
                      onChange={(e) => setSurgeryDate(e.target.value)}
                      className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Preferred Time Slot *
                    </label>
                    <select
                      value={surgeryTime}
                      onChange={(e) => setSurgeryTime(e.target.value)}
                      className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                    >
                      <option value="09:00 AM">09:00 AM (Morning OT)</option>
                      <option value="10:30 AM">10:30 AM (Morning OT)</option>
                      <option value="12:00 PM">12:00 PM (Midday)</option>
                      <option value="02:00 PM">02:00 PM (Afternoon OT)</option>
                      <option value="04:00 PM">04:00 PM (Evening OT)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Clinical Reason / Patient History
                  </label>
                  <textarea
                    rows={3}
                    value={surgeryReason}
                    onChange={(e) => setSurgeryReason(e.target.value)}
                    placeholder="e.g. Diagnosed severe CAD; scheduled for catheterization and stent placement."
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="p-3 bg-teal-50 border border-teal-200 rounded-2xl text-[11px] text-teal-900 leading-relaxed">
                  <strong>Note:</strong> Surgery requests require attending surgeon review and acceptance. Once accepted, your Pre-Surgery Verification checklist will automatically become active in Surgery Care.
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowSurgeryModal(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingSurgery}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{submittingSurgery ? 'Submitting Request...' : 'Submit Surgery Request'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};


export default AppointmentsPage;
