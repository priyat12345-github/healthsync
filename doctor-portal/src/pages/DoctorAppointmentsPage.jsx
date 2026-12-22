import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  User,
  Phone,
  Mail,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  FileText,
  Filter,
  Check,
  X,
  Building,
  AlertCircle,
  Activity,
  MessageSquare
} from 'lucide-react';
import DoctorLayout from '../components/DoctorLayout';
import { doctorAuthAPI } from '../services/api';
import Alert from '../components/Alert';

export const DoctorAppointmentsPage = () => {
  const [appointments, setAppointments] = useState([]);
  const [stats, setStats] = useState({
    pending_requests: 0,
    upcoming_appointments: 0,
    completed_appointments: 0,
    rejected_appointments: 0,
    total_appointments: 0
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('PENDING'); // PENDING | UPCOMING | COMPLETED | ALL
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Details Modal state
  const [selectedApptDetails, setSelectedApptDetails] = useState(null);

  // Reject Modal state
  const [rejectingAppt, setRejectingAppt] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('Unavailable at the requested time slot.');
  const [processingId, setProcessingId] = useState(null);

  useEffect(() => {
    loadAppointments();
  }, []);

  const loadAppointments = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const [list, statsData] = await Promise.all([
        doctorAuthAPI.listAppointments(),
        doctorAuthAPI.getAppointmentStats()
      ]);
      setAppointments(list);
      setStats(statsData);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to load appointments.');
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async (appointmentId) => {
    setProcessingId(appointmentId);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await doctorAuthAPI.acceptAppointment(appointmentId);
      setSuccessMsg('Appointment successfully accepted and confirmed. The patient has been notified.');
      await loadAppointments();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Unable to accept appointment. This slot may already be booked.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleOpenRejectModal = (appt) => {
    setRejectingAppt(appt);
    setRejectionReason('Unavailable at the requested time slot. Please choose another date or time.');
    setErrorMsg('');
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectingAppt) return;
    setProcessingId(rejectingAppt.id);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await doctorAuthAPI.rejectAppointment(rejectingAppt.id, rejectionReason.trim());
      setSuccessMsg(`Appointment for ${rejectingAppt.patient_name || 'the patient'} was rejected with your reason.`);
      setRejectingAppt(null);
      await loadAppointments();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to reject appointment.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleComplete = async (appointmentId) => {
    if (!window.confirm('Mark this consultation as completed?')) return;
    setProcessingId(appointmentId);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await doctorAuthAPI.completeAppointment(appointmentId);
      setSuccessMsg('Consultation marked as completed.');
      await loadAppointments();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to mark appointment completed.');
    } finally {
      setProcessingId(null);
    }
  };

  const filteredAppointments = appointments.filter((a) => {
    const s = String(a.status || '').toUpperCase();
    if (activeTab === 'PENDING') return s === 'PENDING';
    if (activeTab === 'UPCOMING') return s === 'ACCEPTED' || s === 'CONFIRMED';
    if (activeTab === 'COMPLETED') return s === 'COMPLETED';
    if (activeTab === 'PAST') return ['COMPLETED', 'REJECTED', 'CANCELLED'].includes(s);
    return true; // ALL
  });

  return (
    <DoctorLayout
      title="Patient Appointments"
      subtitle="Manage incoming consultation requests, accepted OPD bookings, and patient care schedules."
    >
      <div className="space-y-6">
        {/* KPI Statistics Header Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            onClick={() => setActiveTab('PENDING')}
            className={`p-5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'PENDING'
                ? 'bg-amber-500 text-white border-amber-600 shadow-md shadow-amber-500/20'
                : 'bg-white text-slate-800 border-slate-200 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${activeTab === 'PENDING' ? 'text-amber-100' : 'text-slate-400'}`}>
                Pending Requests
              </span>
              <AlertCircle className={`w-4 h-4 ${activeTab === 'PENDING' ? 'text-white' : 'text-amber-500'}`} />
            </div>
            <div className="text-2xl font-black mt-2">
              {stats.pending_requests}
            </div>
            <p className={`text-[11px] mt-1 ${activeTab === 'PENDING' ? 'text-amber-100' : 'text-slate-500'}`}>
              Awaiting doctor review
            </p>
          </div>

          <div
            onClick={() => setActiveTab('UPCOMING')}
            className={`p-5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'UPCOMING'
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-md shadow-emerald-600/20'
                : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${activeTab === 'UPCOMING' ? 'text-emerald-100' : 'text-slate-400'}`}>
                Upcoming Consultations
              </span>
              <Calendar className={`w-4 h-4 ${activeTab === 'UPCOMING' ? 'text-white' : 'text-emerald-600'}`} />
            </div>
            <div className="text-2xl font-black mt-2">
              {stats.upcoming_appointments}
            </div>
            <p className={`text-[11px] mt-1 ${activeTab === 'UPCOMING' ? 'text-emerald-100' : 'text-slate-500'}`}>
              Accepted and scheduled
            </p>
          </div>

          <div
            onClick={() => setActiveTab('COMPLETED')}
            className={`p-5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'COMPLETED'
                ? 'bg-indigo-600 text-white border-indigo-700 shadow-md shadow-indigo-600/20'
                : 'bg-white text-slate-800 border-slate-200 hover:border-indigo-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${activeTab === 'COMPLETED' ? 'text-indigo-100' : 'text-slate-400'}`}>
                Completed Visits
              </span>
              <CheckCircle2 className={`w-4 h-4 ${activeTab === 'COMPLETED' ? 'text-white' : 'text-indigo-600'}`} />
            </div>
            <div className="text-2xl font-black mt-2">
              {stats.completed_appointments}
            </div>
            <p className={`text-[11px] mt-1 ${activeTab === 'COMPLETED' ? 'text-indigo-100' : 'text-slate-500'}`}>
              Finished consultations
            </p>
          </div>

          <div
            onClick={() => setActiveTab('ALL')}
            className={`p-5 rounded-2xl border transition-all cursor-pointer ${
              activeTab === 'ALL'
                ? 'bg-slate-800 text-white border-slate-900 shadow-md'
                : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${activeTab === 'ALL' ? 'text-slate-300' : 'text-slate-400'}`}>
                Total Appointments
              </span>
              <Clock className={`w-4 h-4 ${activeTab === 'ALL' ? 'text-white' : 'text-slate-500'}`} />
            </div>
            <div className="text-2xl font-black mt-2">
              {stats.total_appointments}
            </div>
            <p className={`text-[11px] mt-1 ${activeTab === 'ALL' ? 'text-slate-300' : 'text-slate-500'}`}>
              All time patient records
            </p>
          </div>
        </div>

        {/* Global Feedback Alerts */}
        {successMsg && (
          <Alert
            type="success"
            title="Success"
            message={successMsg}
            onClose={() => setSuccessMsg('')}
          />
        )}
        {errorMsg && (
          <Alert
            type="error"
            title="Notice"
            message={errorMsg}
            onClose={() => setErrorMsg('')}
          />
        )}

        {/* Sub-Tabs & Action Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto text-xs font-semibold">
            {[
              { id: 'PENDING', label: 'Pending Requests', count: stats.pending_requests },
              { id: 'UPCOMING', label: 'Upcoming (Accepted)', count: stats.upcoming_appointments },
              { id: 'COMPLETED', label: 'Completed', count: stats.completed_appointments },
              { id: 'PAST', label: 'Past / Archival', count: stats.rejected_appointments + stats.cancelled_appointments },
              { id: 'ALL', label: 'All Records', count: stats.total_appointments }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-2 ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white font-bold shadow-sm shadow-indigo-600/30'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    activeTab === tab.id ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <button
            onClick={loadAppointments}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition-colors self-end sm:self-auto"
            title="Refresh List"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        {/* Appointments List Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto text-indigo-600">
              <Calendar className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-800">
              No appointments found in this section
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              There are currently no patient consultations categorized under "{activeTab}". New patient bookings will automatically populate here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredAppointments.map((appt) => {
              const statusStr = String(appt.status || '').toUpperCase();
              const isPending = statusStr === 'PENDING';
              const isAccepted = statusStr === 'ACCEPTED' || statusStr === 'CONFIRMED';
              const pName = appt.patient_name || appt.patientName || 'Registered Patient';
              const pEmail = appt.patient_email || appt.patientEmail;
              const pPhone = appt.patient_phone || appt.patientPhone;

              return (
                <div
                  key={appt.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm hover:shadow-md transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  {/* Left Column: Patient & Booking Details */}
                  <div className="space-y-3 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-teal-500 text-white font-bold text-sm flex items-center justify-center shadow-sm flex-shrink-0">
                        {pName.charAt(0)}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">{pName}</h4>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-0.5">
                          {pEmail && (
                            <span className="flex items-center gap-1">
                              <Mail className="w-3 h-3 text-slate-400" />
                              <span>{pEmail}</span>
                            </span>
                          )}
                          {pPhone && (
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{pPhone}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Status Badge */}
                      <div className="ml-auto lg:ml-0">
                        {isPending && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                            PENDING REQUEST
                          </span>
                        )}
                        {isAccepted && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            ACCEPTED & SCHEDULED
                          </span>
                        )}
                        {statusStr === 'COMPLETED' && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-900 border border-blue-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                            COMPLETED
                          </span>
                        )}
                        {statusStr === 'REJECTED' && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-900 border border-rose-200">
                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                            REJECTED
                          </span>
                        )}
                        {statusStr === 'CANCELLED' && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            CANCELLED BY PATIENT
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Schedule Time & Slot */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                        <div>
                          <span className="text-[10px] text-slate-400 block font-bold uppercase">Requested Date</span>
                          <span className="font-bold text-slate-800">{appt.date || appt.appointmentDate}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                        <div>
                          <span className="text-[10px] text-slate-400 block font-bold uppercase">Requested Slot</span>
                          <span className="font-bold text-slate-800">{appt.time || appt.appointmentTime}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:col-span-2 md:col-span-1">
                        <Building className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                        <div className="truncate">
                          <span className="text-[10px] text-slate-400 block font-bold uppercase">Facility</span>
                          <span className="font-medium text-slate-800 truncate block">
                            {appt.hospital || appt.hospital_name || 'Partner Facility'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Consultation Reason & Doctor Notes */}
                    <div className="text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Patient's Reason</span>
                        {(appt.reason?.toLowerCase().includes('surgery') || appt.reason?.toLowerCase().includes('[surgery')) && (
                          <span className="text-[10px] bg-indigo-100 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-md font-bold uppercase tracking-wider flex items-center gap-1">
                            <Activity className="w-3 h-3 text-indigo-600" />
                            <span>Surgery Procedure</span>
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 bg-slate-50/60 p-2.5 rounded-xl border border-slate-100 italic">
                        "{appt.reason}"
                      </p>
                    </div>

                    {appt.doctor_response && (
                      <div className="text-xs text-rose-800 bg-rose-50/70 p-2.5 rounded-xl border border-rose-200">
                        <span className="font-bold">Doctor's Clinical Note:</span> {appt.doctor_response}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Actions */}
                  <div className="flex lg:flex-col items-center justify-end gap-2 lg:min-w-[180px] pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedApptDetails(appt)}
                      className="w-full px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>About Appointment</span>
                    </button>

                    {isPending && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleAccept(appt.id)}
                          disabled={processingId === appt.id}
                          className="w-full px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-emerald-600/30 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{processingId === appt.id ? 'Confirming...' : '✓ Confirm Appointment'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenRejectModal(appt)}
                          disabled={processingId === appt.id}
                          className="w-full px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <X className="w-4 h-4" />
                          <span>Reject...</span>
                        </button>
                      </>
                    )}

                    {isAccepted && (
                      <>
                        <a
                          href="/surgery-care"
                          className="w-full px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5"
                        >
                          <Activity className="w-3.5 h-3.5 text-teal-400" />
                          <span>Pre / Post Surgery Care</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => handleComplete(appt.id)}
                          disabled={processingId === appt.id}
                          className="w-full px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-emerald-600/30 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{processingId === appt.id ? 'Updating...' : 'Mark Completed'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* About This Appointment & Patient Case Modal */}
        {selectedApptDetails && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-xl w-full border border-slate-200 shadow-2xl p-6 relative space-y-5 animate-in fade-in zoom-in-95 duration-200">
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">About Consultation Appointment</h3>
                    <p className="text-[11px] text-slate-400 font-mono">Ref ID: {selectedApptDetails.id}</p>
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
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">Appointment Status</span>
                <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                  String(selectedApptDetails.status).toUpperCase() === 'PENDING'
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : ['ACCEPTED', 'CONFIRMED'].includes(String(selectedApptDetails.status).toUpperCase())
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-slate-200 text-slate-800'
                }`}>
                  {String(selectedApptDetails.status).toUpperCase() === 'PENDING' ? '⏳ PENDING DOCTOR CONFIRMATION' : selectedApptDetails.status}
                </span>
              </div>

              {/* Patient Information Card */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Patient Details</span>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-sm flex items-center justify-center">
                    {(selectedApptDetails.patient_name || selectedApptDetails.patientName || 'P').charAt(0)}
                  </div>
                  <div>
                    <h4 className="font-black text-slate-900 text-sm">
                      {selectedApptDetails.patient_name || selectedApptDetails.patientName || 'Patient'}
                    </h4>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-0.5">
                      <span className="flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        {selectedApptDetails.patient_email || selectedApptDetails.patientEmail || 'No email registered'}
                      </span>
                      {selectedApptDetails.patient_phone && (
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {selectedApptDetails.patient_phone}
                        </span>
                      )}
                    </div>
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
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Requested Slot</span>
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    <span>{selectedApptDetails.time || selectedApptDetails.appointmentTime}</span>
                  </div>
                </div>

                <div className="col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Medical Facility / Clinic</span>
                  <div className="flex items-center gap-1.5 font-medium text-slate-800">
                    <Building className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                    <span>{selectedApptDetails.hospital || selectedApptDetails.hospital_name || 'HealthSync Partner Facility'}</span>
                  </div>
                </div>
              </div>

              {/* Clinical Reason & Surgical Details */}
              <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-indigo-900 uppercase">Patient's Reason / Case Description</span>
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

              {selectedApptDetails.doctor_response && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs">
                  <span className="font-bold text-rose-900 block mb-0.5">Clinical Note by Doctor:</span>
                  <p className="text-rose-800">{selectedApptDetails.doctor_response}</p>
                </div>
              )}

              {/* Milestone 9 Care & Communication Shortcuts */}
              <div className="p-3.5 rounded-2xl bg-slate-900 text-white text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-teal-400 flex items-center gap-1.5">
                    <Activity className="w-4 h-4" />
                    <span>Pre / Post Surgery & Patient Chat</span>
                  </span>
                  <span className="text-[10px] text-slate-400">Milestone 9 Active</span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Track pre-surgery diagnostic checklists, review post-op wound photos, and maintain private doctor-patient conversation.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href="/surgery-care"
                    onClick={() => setSelectedApptDetails(null)}
                    className="px-3 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-600 text-slate-950 font-bold text-[11px] transition-colors flex items-center gap-1"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Open Surgery Care & Verification</span>
                  </a>
                  <a
                    href="/surgery-care"
                    onClick={() => setSelectedApptDetails(null)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] transition-colors flex items-center gap-1 border border-slate-700"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-teal-400" />
                    <span>Doctor-Patient Chat</span>
                  </a>
                </div>
              </div>

              {/* Footer Modal Actions */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedApptDetails(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-semibold"
                >
                  Close
                </button>

                <div className="flex items-center gap-2">
                  {String(selectedApptDetails.status).toUpperCase() === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const apptToReject = selectedApptDetails;
                          setSelectedApptDetails(null);
                          handleOpenRejectModal(apptToReject);
                        }}
                        className="px-4 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold transition-colors"
                      >
                        Reject...
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const apptId = selectedApptDetails.id;
                          setSelectedApptDetails(null);
                          await handleAccept(apptId);
                        }}
                        disabled={processingId === selectedApptDetails.id}
                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/30 transition-all flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>✓ Confirm Appointment</span>
                      </button>
                    </>
                  )}

                  {['ACCEPTED', 'CONFIRMED'].includes(String(selectedApptDetails.status).toUpperCase()) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const apptId = selectedApptDetails.id;
                        setSelectedApptDetails(null);
                        await handleComplete(apptId);
                      }}
                      disabled={processingId === selectedApptDetails.id}
                      className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/30 transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Mark Consultation Completed</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Doctor Rejection Note Modal */}
        {rejectingAppt && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 relative space-y-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 text-rose-600 font-bold text-base">
                  <XCircle className="w-5 h-5" />
                  <span>Reject Consultation Request</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRejectingAppt(null)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <span className="text-slate-400 block font-medium">Patient</span>
                <span className="font-bold text-slate-800 text-sm">
                  {rejectingAppt.patient_name || 'Patient'}
                </span>
                <span className="text-slate-500 block mt-1">
                  Requested: {rejectingAppt.date} at {rejectingAppt.time}
                </span>
              </div>

              <form onSubmit={handleConfirmReject} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Rejection Reason / Guidance for Patient *
                  </label>
                  <textarea
                    rows="3"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    required
                    placeholder="Provide a brief clinical or operational explanation..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <span className="text-[10px] text-slate-400 block w-full font-bold">Quick Templates:</span>
                  {[
                    'Emergency duty during requested slot.',
                    'Outside OPD hours. Please book morning slot.',
                    'Please schedule with Cardiology triage desk.'
                  ].map((tmpl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRejectionReason(tmpl)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-medium rounded-lg transition-colors text-left"
                    >
                      {tmpl}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setRejectingAppt(null)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={processingId === rejectingAppt.id}
                    className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-rose-600/30 transition-all disabled:opacity-50"
                  >
                    {processingId === rejectingAppt.id ? 'Rejecting...' : 'Confirm Rejection'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DoctorLayout>
  );
};

export default DoctorAppointmentsPage;
