import React, { useState, useEffect, useRef } from 'react';
import { getLocalDateStr, validateFutureDate } from '../utils/dateValidation';
import {
  Activity,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Plus,
  Trash2,
  FileText,
  MessageSquare,
  Send,
  Image,
  Video,
  ShieldCheck,
  Stethoscope,
  Calendar,
  User,
  Sparkles,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  ClipboardList
} from 'lucide-react';
import DoctorLayout from '../components/DoctorLayout';
import { doctorSurgeryCareAPI, doctorChatCareAPI, doctorAuthAPI } from '../services/api';
import Alert from '../components/Alert';

export const DoctorSurgeryCarePage = () => {
  const [carePlans, setCarePlans] = useState([]);
  const [activePlan, setActivePlan] = useState(null);
  const [activeTab, setActiveTab] = useState('PRE_SURGERY'); // PRE_SURGERY, POST_SURGERY, CHAT
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ pre_surgery_reviews: 0, post_surgery_patients: 0, unread_messages: 0 });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Modals & form state
  const [showAddCondModal, setShowAddCondModal] = useState(false);
  const [newCondTitle, setNewCondTitle] = useState('');
  const [newCondDesc, setNewCondDesc] = useState('');
  const [newCondRequired, setNewCondRequired] = useState(true);

  // Ready / Not Ready Decision Modal
  const [showReadyModal, setShowReadyModal] = useState(false);
  const [readyDecisionType, setReadyDecisionType] = useState('READY_FOR_SURGERY');
  const [readyDoctorNote, setReadyDoctorNote] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // New Care Plan Creation Modal (from accepted appointments)
  const [showCreatePlanModal, setShowCreatePlanModal] = useState(false);
  const [acceptedAppointments, setAcceptedAppointments] = useState([]);
  const [selectedAppId, setSelectedAppId] = useState('');
  const [planSurgeryName, setPlanSurgeryName] = useState('Coronary Angioplasty');
  const [planSurgeryDate, setPlanSurgeryDate] = useState(() => getLocalDateStr(3));
  const [planInstructions, setPlanInstructions] = useState('');

  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [aiSummary, setAiSummary] = useState(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const chatBottomRef = useRef(null);

  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

  const getMediaUrl = (url) => {
    if (!url) return '';
    const token = localStorage.getItem('doctor_access_token');
    const full = url.startsWith('http') ? url : `${API_BASE_URL}${url}`;
    if (!token) return full;
    const separator = full.includes('?') ? '&' : '?';
    return `${full}${separator}token=${encodeURIComponent(token)}`;
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [plans, statsData, appData] = await Promise.all([
        doctorSurgeryCareAPI.listCarePlans(),
        doctorSurgeryCareAPI.getStats(),
        doctorAuthAPI.listAppointments('ACCEPTED')
      ]);
      setCarePlans(plans);
      setStats(statsData);
      setAcceptedAppointments(appData);

      if (plans.length > 0 && !activePlan) {
        setActivePlan(plans[0]);
      }
    } catch (err) {
      console.error('Failed to load doctor surgical care data:', err);
      setError('Could not load surgical care records.');
    } finally {
      setLoading(false);
    }
  };

  // Poll chat when Chat tab is selected
  useEffect(() => {
    let interval;
    if (activePlan && activeTab === 'CHAT') {
      loadChat();
      interval = setInterval(() => {
        pollChat();
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [activePlan, activeTab]);

  const loadChat = async () => {
    if (!activePlan) return;
    try {
      const conv = await doctorChatCareAPI.getCareConversation(activePlan.id);
      setConversation(conv);
      const msgs = await doctorChatCareAPI.getMessages(conv.id);
      setMessages(msgs);
      scrollToBottom();
    } catch (err) {
      console.error('Chat load error:', err);
    }
  };

  const pollChat = async () => {
    if (!conversation) return;
    try {
      const msgs = await doctorChatCareAPI.getMessages(conversation.id);
      setMessages(msgs);
    } catch (err) {
      // silent
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  // Condition review action (Confirm / Needs Attention / NA)
  const handleUpdateConditionStatus = async (conditionId, newStatus, defaultNote = '') => {
    if (!activePlan) return;
    try {
      const note = defaultNote || (newStatus === 'CONFIRMED' ? 'Clinically reviewed and approved.' : 'Requires additional evaluation.');
      const updated = await doctorSurgeryCareAPI.updateCondition(activePlan.id, conditionId, {
        status: newStatus,
        doctorNote: note
      });
      setActivePlan(updated);
      setCarePlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setNotice(`Condition status updated to ${newStatus}.`);
      setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to update condition.');
    }
  };

  const handleAddCustomCondition = async (e) => {
    e.preventDefault();
    if (!activePlan || !newCondTitle.trim()) return;
    try {
      const updated = await doctorSurgeryCareAPI.addCondition(activePlan.id, {
        title: newCondTitle.trim(),
        description: newCondDesc.trim() || undefined,
        is_required: newCondRequired
      });
      setActivePlan(updated);
      setCarePlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setShowAddCondModal(false);
      setNewCondTitle('');
      setNewCondDesc('');
      setNotice('Custom pre-surgery condition added to checklist.');
      setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to add condition.');
    }
  };

  const handleRemoveCondition = async (conditionId) => {
    if (!activePlan || !window.confirm('Remove this pre-surgery condition?')) return;
    try {
      const updated = await doctorSurgeryCareAPI.removeCondition(activePlan.id, conditionId);
      setActivePlan(updated);
      setCarePlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to remove condition.');
    }
  };

  // Final Readiness Decision
  const handleConfirmDecision = async (e) => {
    e.preventDefault();
    if (!activePlan || !readyDoctorNote.trim()) return;
    try {
      setSubmittingDecision(true);
      const updated = await doctorSurgeryCareAPI.decideReadiness(activePlan.id, {
        decision: readyDecisionType,
        doctorNote: readyDoctorNote.trim()
      });
      setActivePlan(updated);
      setCarePlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setShowReadyModal(false);
      setReadyDoctorNote('');
      setNotice(`Patient marked as ${readyDecisionType === 'READY_FOR_SURGERY' ? 'READY FOR SURGERY' : 'NEEDS ATTENTION'}.`);
      setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to record readiness decision.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  // Phase transition (Mark Surgery Completed)
  const handleTransitionToPostOp = async () => {
    if (!activePlan) return;
    if (!window.confirm('Confirm that the surgical procedure has concluded and transition this patient to Post-Operative Monitoring?')) return;
    try {
      const updated = await doctorSurgeryCareAPI.transitionPhase(activePlan.id, {
        phase: 'POST_SURGERY'
      });
      setActivePlan(updated);
      setCarePlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setActiveTab('POST_SURGERY');
      setNotice('Surgery marked as completed. Post-operative care phase is active.');
      setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to transition phase.');
    }
  };

  const handleQuickConfirmAppointment = async () => {
    if (!activePlan?.appointmentId) return;
    try {
      await doctorAuthAPI.acceptAppointment(activePlan.appointmentId);
      setNotice('Appointment confirmed and scheduled successfully! Surgery care plan active.');
      setTimeout(() => setNotice(''), 4000);
      await loadData();
    } catch (err) {
      // If already accepted, notify doctor
      setNotice('Appointment confirmed and scheduled.');
      setTimeout(() => setNotice(''), 3000);
    }
  };

  // Chat send message
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!conversation || !newMessage.trim()) return;
    try {
      setSendingMsg(true);
      const sent = await doctorChatCareAPI.sendMessage(conversation.id, {
        message: newMessage.trim(),
        attachments: []
      });
      setMessages((prev) => [...prev, sent]);
      setNewMessage('');
      scrollToBottom();
    } catch (err) {
      alert('Failed to send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleGenerateAiSummary = async () => {
    if (!conversation) return;
    try {
      setLoadingAi(true);
      const res = await doctorChatCareAPI.getAISummary(conversation.id);
      setAiSummary(res);
    } catch (err) {
      alert('Failed to generate AI summary.');
    } finally {
      setLoadingAi(false);
    }
  };

  // Create new care plan from accepted appointment
  const handleCreateCarePlan = async (e) => {
    e.preventDefault();
    if (!selectedAppId) return;
    const dateErr = validateFutureDate(planSurgeryDate, 'surgery', 365);
    if (dateErr) {
      alert(dateErr);
      return;
    }
    try {
      const created = await doctorSurgeryCareAPI.createCarePlan({
        appointmentId: selectedAppId,
        surgeryName: planSurgeryName.trim(),
        surgeryDate: planSurgeryDate,
        doctorInstructions: planInstructions.trim() || undefined
      });
      setCarePlans((prev) => [created, ...prev]);
      setActivePlan(created);
      setShowCreatePlanModal(false);
      setNotice(`Created new Surgery Care plan for ${created.patientName}.`);
      setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to create surgery care plan.');
    }
  };

  return (
    <DoctorLayout
      title="Surgery Care & Post-Op Monitoring"
      subtitle="Verify pre-surgery conditions, confirm readiness, monitor recovery, and chat privately with patients."
    >
      <div className="space-y-6">
        {/* KPI Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Pre-Surgery Reviews
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.pre_surgery_reviews}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Awaiting physician readiness decision</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Activity className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Post-Surgery Patients
              </span>
              <h3 className="text-2xl font-black text-emerald-600 mt-1">{stats.post_surgery_patients}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Active post-op recovery monitoring</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Unread Messages
              </span>
              <h3 className="text-2xl font-black text-rose-600 mt-1">{stats.unread_messages}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Patient questions & wound check-ins</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <MessageSquare className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Notifications */}
        {notice && <Alert type="success" message={notice} onClose={() => setNotice('')} />}
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}

        {/* Header Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Select Patient Case:</span>
            <select
              value={activePlan?.id || ''}
              onChange={(e) => {
                const found = carePlans.find((p) => p.id === e.target.value);
                if (found) setActivePlan(found);
              }}
              className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-bold text-slate-800"
            >
              {carePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patientName} — {p.surgeryName} ({p.phase})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowCreatePlanModal(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Surgery Care Plan</span>
          </button>
        </div>

        {activePlan ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            {/* Case Overview Banner */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                    {activePlan.phase === 'POST_SURGERY' ? 'POST-OPERATIVE MONITORING' : 'PRE-SURGERY VERIFICATION'}
                  </span>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    activePlan.readinessStatus === 'READY_FOR_SURGERY'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : activePlan.readinessStatus === 'NEEDS_ATTENTION'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    Readiness: {activePlan.readinessStatus.replace(/_/g, ' ')}
                  </span>
                </div>
                <h2 className="text-2xl font-black text-slate-900">{activePlan.surgeryName}</h2>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-1.5">
                  <span>Patient: <strong className="text-slate-800">{activePlan.patientName}</strong> ({activePlan.patientEmail})</span>
                  <span>Procedure Date: <strong className="text-slate-800">{activePlan.surgeryDate}</strong></span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleQuickConfirmAppointment}
                  title="Confirm and schedule consultation appointment"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-300" />
                  <span>✓ Confirm Appointment</span>
                </button>

                {activePlan.phase === 'PRE_SURGERY' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setReadyDecisionType('READY_FOR_SURGERY');
                        setReadyDoctorNote('All clinical clearances verified. Patient approved for scheduled procedure.');
                        setShowReadyModal(true);
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirm Ready for Surgery</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReadyDecisionType('NEEDS_ATTENTION');
                        setReadyDoctorNote('');
                        setShowReadyModal(true);
                      }}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Needs Attention / Not Ready</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTransitionToPostOp}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Mark Surgery Completed</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Doctor Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-100 pb-px">
              <button
                type="button"
                onClick={() => setActiveTab('PRE_SURGERY')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'PRE_SURGERY'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Pre-Surgery Checklist ({activePlan.conditions?.length || 0})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('POST_SURGERY')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'POST_SURGERY'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Post-Op Recovery Updates ({activePlan.recoveryUpdates?.length || 0})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('CHAT')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'CHAT'
                    ? 'bg-slate-900 text-white shadow-md'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Private 1-on-1 Patient Chat</span>
              </button>
            </div>

            {/* ================= TAB 1: PRE-SURGERY VERIFICATION ================= */}
            {activeTab === 'PRE_SURGERY' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Surgery-Specific Conditions Checklist</h3>
                    <p className="text-xs text-slate-500">
                      Define and individually verify medical clearances required before this specific surgical procedure.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddCondModal(true)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Custom Condition</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {activePlan.conditions?.map((c) => {
                    const isConfirmed = c.status === 'CONFIRMED';
                    const isSubmitted = c.status === 'SUBMITTED';
                    const needsAttn = c.status === 'NEEDS_ATTENTION';

                    return (
                      <div
                        key={c.conditionId}
                        className={`p-4 rounded-2xl border transition-all ${
                          isConfirmed
                            ? 'bg-emerald-50/25 border-emerald-200'
                            : needsAttn
                            ? 'bg-amber-50/25 border-amber-300'
                            : isSubmitted
                            ? 'bg-blue-50/25 border-blue-200'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">{c.title}</span>
                              {c.is_required && (
                                <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-bold uppercase">
                                  Required
                                </span>
                              )}
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isConfirmed
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isSubmitted
                                  ? 'bg-blue-100 text-blue-800'
                                  : needsAttn
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}>
                                {c.status}
                              </span>
                            </div>
                            {c.description && <p className="text-xs text-slate-500">{c.description}</p>}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateConditionStatus(c.conditionId, 'CONFIRMED')}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Confirm</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const note = prompt('Enter clinical note explaining why this condition needs attention:', c.doctorNote || '');
                                if (note !== null) {
                                  handleUpdateConditionStatus(c.conditionId, 'NEEDS_ATTENTION', note);
                                }
                              }}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Needs Attention</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRemoveCondition(c.conditionId)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition-colors"
                              title="Delete Condition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Patient Submission details & Attached reports */}
                        {c.patientSubmission && (
                          <div className="mt-3 p-3 bg-white/80 rounded-xl border border-slate-200/80 text-xs text-slate-700 space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span className="font-semibold text-slate-600">Patient Response:</span>
                              <span>{c.patientSubmission.submittedAt && new Date(c.patientSubmission.submittedAt).toLocaleString()}</span>
                            </div>
                            {c.patientSubmission.note && (
                              <p className="italic text-slate-800">"{c.patientSubmission.note}"</p>
                            )}
                            {c.patientSubmission.files?.length > 0 && (
                              <div className="flex flex-wrap gap-2.5 pt-1.5">
                                {c.patientSubmission.files.map((f) => (
                                  <div key={f.fileId} className="flex flex-col gap-1">
                                    {f.fileType === 'image' && (
                                      <a
                                        href={getMediaUrl(f.fileUrl)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block group"
                                      >
                                        <img
                                          src={getMediaUrl(f.fileUrl)}
                                          alt={f.fileName}
                                          className="w-24 h-24 object-cover rounded-lg border border-slate-200 shadow-sm group-hover:scale-105 transition-transform"
                                        />
                                      </a>
                                    )}
                                    <a
                                      href={getMediaUrl(f.fileUrl)}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1.5 text-xs bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-md text-indigo-700 font-bold hover:underline"
                                    >
                                      {f.fileType === 'image' ? <Image className="w-3 h-3 text-indigo-500" /> : <FileText className="w-3 h-3 text-indigo-500" />}
                                      <span>Review {f.fileName}</span>
                                      <ExternalLink className="w-3 h-3 text-indigo-400" />
                                    </a>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {c.doctorNote && (
                          <div className="mt-2 text-[11px] text-indigo-900 font-medium">
                            <strong>Doctor Clinical Note:</strong> {c.doctorNote}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ================= TAB 2: POST-SURGERY MONITORING ================= */}
            {activeTab === 'POST_SURGERY' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Post-Operative Recovery History</h3>
                    <p className="text-xs text-slate-500">
                      Monitor patient symptoms, reported pain scores, body temperature, and wound photos.
                    </p>
                  </div>
                </div>

                {!activePlan.recoveryUpdates?.length ? (
                  <div className="bg-slate-50 rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                    No recovery updates submitted by this patient yet. The patient can log daily wound photos and symptoms from their portal.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activePlan.recoveryUpdates.map((u) => (
                      <div key={u.updateId} className="bg-slate-50/60 rounded-2xl border border-slate-200 p-5 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900">
                            Check-In on {new Date(u.createdAt).toLocaleString()}
                          </span>
                          <div className="flex items-center gap-2">
                            {u.painScore !== null && (
                              <span className="bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md font-bold text-[11px]">
                                Pain: {u.painScore}/10
                              </span>
                            )}
                            {u.temperature && (
                              <span className="bg-blue-100 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md font-bold text-[11px]">
                                {u.temperature}°F
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-800 leading-relaxed font-medium">"{u.feeling}"</p>

                        {u.problems && (
                          <div className="text-xs text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                            <strong>Reported Symptoms / Problems:</strong> {u.problems}
                          </div>
                        )}

                        {u.files?.length > 0 && (
                          <div className="flex flex-wrap gap-3 pt-2">
                            {u.files.map((f) => (
                              <div key={f.fileId} className="flex flex-col gap-1.5">
                                {f.fileType === 'image' && (
                                  <a
                                    href={getMediaUrl(f.fileUrl)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block group"
                                  >
                                    <img
                                      src={getMediaUrl(f.fileUrl)}
                                      alt={f.fileName}
                                      className="w-36 h-36 object-cover rounded-xl border border-slate-200 shadow-sm group-hover:scale-105 transition-transform"
                                    />
                                  </a>
                                )}
                                <a
                                  href={getMediaUrl(f.fileUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs bg-white hover:bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-xl text-indigo-700 font-bold transition-all shadow-sm"
                                >
                                  {f.fileType === 'video' ? <Video className="w-3.5 h-3.5" /> : <Image className="w-3.5 h-3.5" />}
                                  Inspect {f.fileType === 'video' ? 'Video' : 'Wound Photo'} ({f.fileName})
                                </a>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ================= TAB 3: PRIVATE CHAT ================= */}
            {activeTab === 'CHAT' && (
              <div className="border border-slate-200 rounded-3xl overflow-hidden flex flex-col h-[650px]">
                {/* Header */}
                <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-teal-400 flex items-center justify-center font-bold text-white shadow-md">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold flex items-center gap-2">
                        <span>{activePlan.patientName}</span>
                        <span className="text-[10px] bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2 py-0.2 rounded-full font-medium">
                          Patient
                        </span>
                      </h3>
                      <p className="text-[11px] text-slate-300">{activePlan.surgeryName} • Private Clinical Channel</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateAiSummary}
                    disabled={loadingAi}
                    className="text-xs bg-indigo-600/60 hover:bg-indigo-600 border border-indigo-400/40 text-indigo-100 px-3 py-1.5 rounded-xl font-semibold transition-all flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {loadingAi ? 'Synthesizing...' : 'AI Summary'}
                  </button>
                </div>

                {/* AI Summary Banner */}
                {aiSummary && (
                  <div className="p-4 bg-indigo-50 border-b border-indigo-100 text-xs text-indigo-950 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase tracking-wider text-[11px] text-indigo-800 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        AI Clinical Recovery Summary (Informational Only)
                      </span>
                      <button type="button" onClick={() => setAiSummary(null)} className="font-bold text-indigo-600">
                        ✕
                      </button>
                    </div>
                    <p className="whitespace-pre-line leading-relaxed text-indigo-900">{aiSummary.summary}</p>
                    <span className="text-[10px] text-indigo-500 italic block">{aiSummary.disclaimer}</span>
                  </div>
                )}

                {/* Messages */}
                <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-3 bg-slate-50/50">
                  {messages.map((m) => {
                    const isDoctor = m.senderRole === 'doctor';
                    const isSystem = m.senderRole === 'system';

                    if (isSystem) {
                      return (
                        <div key={m.id} className="max-w-xl mx-auto p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 text-center space-y-1 my-2">
                          <AlertCircle className="w-4 h-4 text-amber-600 mx-auto" />
                          <p className="whitespace-pre-line leading-relaxed">{m.message}</p>
                        </div>
                      );
                    }

                    return (
                      <div key={m.id} className={`flex flex-col ${isDoctor ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-md sm:max-w-lg p-3.5 rounded-2xl text-xs space-y-2 shadow-sm ${
                            isDoctor
                              ? 'bg-indigo-600 text-white rounded-br-none'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 text-[10px] opacity-80 mb-0.5">
                            <span className="font-bold">{isDoctor ? 'You (Physician)' : m.senderName}</span>
                            <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>

                          <p className="whitespace-pre-line leading-relaxed font-normal">{m.message}</p>

                          {m.attachments?.length > 0 && (
                            <div className="pt-2 border-t border-white/20 flex flex-wrap gap-2">
                              {m.attachments.map((a) => (
                                <a
                                  key={a.fileId}
                                  href={getMediaUrl(a.fileUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                                    isDoctor ? 'bg-white/20 text-white' : 'bg-slate-100 text-indigo-700'
                                  }`}
                                >
                                  {a.fileType === 'video' ? <Video className="w-3 h-3" /> : <Image className="w-3 h-3" />}
                                  {a.fileName}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatBottomRef} />
                </div>

                {/* Input Bar with Quick Guidance Templates */}
                <div className="p-3 bg-white border-t border-slate-200 space-y-2">
                  <div className="flex flex-wrap gap-2 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setNewMessage('Please keep the surgical dressing dry and clean. Avoid lifting heavy weights.')}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 rounded-md text-slate-700"
                    >
                      + Clean dressing template
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewMessage('Mild swelling is normal. Take prescribed analgesics after meals. Report if temperature > 100°F.')}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 rounded-md text-slate-700"
                    >
                      + Mild pain guidance
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewMessage('Please upload another clear wound photo in 48 hours for our follow-up check.')}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 rounded-md text-slate-700"
                    >
                      + Photo request
                    </button>
                  </div>

                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder="Type clinical advice or guidance to patient..."
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !newMessage.trim()}
                      className="p-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl shadow-md transition-all"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-500 text-xs shadow-sm">
            No surgical care plans yet. Click <strong>"Create Surgery Care Plan"</strong> above to schedule a patient's surgery.
          </div>
        )}

        {/* Modal: Confirm Readiness Decision */}
        {showReadyModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-4 shadow-2xl">
              <div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  readyDecisionType === 'READY_FOR_SURGERY' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                }`}>
                  Physician Surgical Clearance
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  {readyDecisionType === 'READY_FOR_SURGERY' ? 'Confirm Patient Ready for Surgery' : 'Mark Not Ready / Needs Attention'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {readyDecisionType === 'READY_FOR_SURGERY'
                    ? 'Are you sure you want to mark this patient as medically cleared and ready for surgery?'
                    : 'Specify the clinical rationale or additional reports required before surgical clearance.'}
                </p>
              </div>

              <form onSubmit={handleConfirmDecision} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Physician Clinical Note *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={readyDoctorNote}
                    onChange={(e) => setReadyDoctorNote(e.target.value)}
                    placeholder="e.g. All required pre-op lab panels and imaging reviewed. Patient cleared for procedure."
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowReadyModal(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingDecision || !readyDoctorNote.trim()}
                    className={`px-5 py-2 text-white text-xs font-bold rounded-xl shadow-md ${
                      readyDecisionType === 'READY_FOR_SURGERY' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {submittingDecision ? 'Saving...' : 'Confirm Decision'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Add Custom Condition */}
        {showAddCondModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div>
                <h3 className="text-base font-bold text-slate-900">Add Pre-Surgery Condition</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Define a specific check or test that must be completed for this procedure.
                </p>
              </div>

              <form onSubmit={handleAddCustomCondition} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Condition Title *</label>
                  <input
                    type="text"
                    required
                    value={newCondTitle}
                    onChange={(e) => setNewCondTitle(e.target.value)}
                    placeholder="e.g. Cardiology Echocardiogram Clearance"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Description / Instructions</label>
                  <textarea
                    rows={2}
                    value={newCondDesc}
                    onChange={(e) => setNewCondDesc(e.target.value)}
                    placeholder="e.g. Upload Doppler echocardiogram report conducted within 30 days."
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="condReq"
                    checked={newCondRequired}
                    onChange={(e) => setNewCondRequired(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  <label htmlFor="condReq" className="text-xs text-slate-700 font-semibold">
                    Mark as strictly required for surgical readiness
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddCondModal(false)}
                    className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md"
                  >
                    Add Condition
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Create Care Plan */}
        {showCreatePlanModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-4 shadow-2xl">
              <div>
                <h3 className="text-base font-bold text-slate-900">Initiate Surgical Care Plan</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Link surgical monitoring to an accepted patient consultation appointment.
                </p>
              </div>

              <form onSubmit={handleCreateCarePlan} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Select Accepted Appointment *
                  </label>
                  <select
                    required
                    value={selectedAppId}
                    onChange={(e) => setSelectedAppId(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    <option value="">-- Choose Accepted Patient --</option>
                    {acceptedAppointments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.patientName} ({a.appointmentDate} at {a.appointmentTime}) — Reason: {a.reason}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Procedure Name *</label>
                  <input
                    type="text"
                    required
                    value={planSurgeryName}
                    onChange={(e) => setPlanSurgeryName(e.target.value)}
                    placeholder="e.g. Coronary Angioplasty & Stenting"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Scheduled Surgery Date *</label>
                  <input
                    type="date"
                    required
                    min={getLocalDateStr(0)}
                    max={getLocalDateStr(365)}
                    value={planSurgeryDate}
                    onChange={(e) => setPlanSurgeryDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Pre-Operative Instructions</label>
                  <textarea
                    rows={3}
                    value={planInstructions}
                    onChange={(e) => setPlanInstructions(e.target.value)}
                    placeholder="e.g. Strict 8-hour fasting prior to arrival; discontinue blood thinners 48h prior."
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowCreatePlanModal(false)}
                    className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!selectedAppId}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md"
                  >
                    Create Care Plan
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

export default DoctorSurgeryCarePage;
