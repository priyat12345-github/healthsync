import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getLocalDateStr, validateFutureDate } from '../utils/dateValidation';
import {
  Activity,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Upload,
  FileText,
  MessageSquare,
  Send,
  Image,
  Video,
  ShieldCheck,
  Stethoscope,
  Calendar,
  Building,
  Sparkles,
  RefreshCw,
  AlertCircle,
  HelpCircle,
  Camera,
  Plus,
  X,
  Heart
} from 'lucide-react';
import { surgeryCareAPI, chatCareAPI, appointmentAPI, doctorAPI } from '../services/api';
import Alert from '../components/Alert';

export const SurgeryCarePage = () => {
  const { id: paramCareId } = useParams();
  const [carePlans, setCarePlans] = useState([]);
  const [activePlan, setActivePlan] = useState(null);
  const [activeTab, setActiveTab] = useState('PRE_SURGERY'); // PRE_SURGERY, POST_SURGERY, CHAT
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const getMediaUrl = (url) => {
    if (!url) return '';
    const token = localStorage.getItem('healthsync_token');
    const full = url.startsWith('http') ? url : `${API_BASE_URL}${url}`;
    if (!token) return full;
    const separator = full.includes('?') ? '&' : '?';
    return `${full}${separator}token=${encodeURIComponent(token)}`;
  };

  // Surgery Appointment Booking Modal State
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [availableDoctors, setAvailableDoctors] = useState([]);
  const [bookingDoctorId, setBookingDoctorId] = useState('');
  const [bookingSurgeryName, setBookingSurgeryName] = useState('Coronary Angioplasty');
  const [bookingCustomSurgery, setBookingCustomSurgery] = useState('');
  const [bookingDate, setBookingDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });
  const [bookingTime, setBookingTime] = useState('10:00 AM');
  const [bookingReason, setBookingReason] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // Quick Photo/Video Upload Modal State
  const [showQuickPhotoModal, setShowQuickPhotoModal] = useState(false);
  const [quickPhotoFiles, setQuickPhotoFiles] = useState([]);
  const [quickPhotoNote, setQuickPhotoNote] = useState('');
  const [quickPainScore, setQuickPainScore] = useState(2);
  const [quickTemperature, setQuickTemperature] = useState('98.6');
  const [submittingQuickPhoto, setSubmittingQuickPhoto] = useState(false);

  // Pre-surgery condition submission modal
  const [selectedCondition, setSelectedCondition] = useState(null);
  const [submissionNote, setSubmissionNote] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);

  // Post-surgery recovery update state
  const [feeling, setFeeling] = useState('');
  const [problems, setProblems] = useState('');
  const [painScore, setPainScore] = useState(2);
  const [temperature, setTemperature] = useState('98.6');
  const [recoveryFiles, setRecoveryFiles] = useState([]);
  const [submittingRecovery, setSubmittingRecovery] = useState(false);

  // Private chat state
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [chatAttachments, setChatAttachments] = useState([]);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [aiSummary, setAiSummary] = useState(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const chatBottomRef = useRef(null);

  // Initial load

  useEffect(() => {
    fetchCarePlans();
    loadDoctors();
  }, [paramCareId]);

  const loadDoctors = async () => {
    try {
      const data = await doctorAPI.getDoctors();
      const list = data?.doctors || (Array.isArray(data) ? data : []);
      setAvailableDoctors(list);
      if (list.length > 0) {
        setBookingDoctorId(list[0].id || list[0]._id);
      }
    } catch (err) {
      console.error('Error fetching doctors:', err);
    }
  };

  const handleBookSurgeryAppointment = async (e) => {
    e.preventDefault();
    if (!bookingDoctorId) {
      alert('Please select a surgeon.');
      return;
    }
    const dateErr = validateFutureDate(bookingDate, 'surgery', 365, bookingTime);
    if (dateErr) {
      alert(dateErr);
      return;
    }
    const finalSurgeryName = bookingSurgeryName === 'Other / Custom Procedure' ? bookingCustomSurgery.trim() : bookingSurgeryName;
    if (!finalSurgeryName) {
      alert('Please enter or select the surgery procedure name.');
      return;
    }

    try {
      setSubmittingBooking(true);
      const chosenDoc = availableDoctors.find((d) => (d.id || d._id) === bookingDoctorId);
      const compositeReason = `[SURGERY: ${finalSurgeryName}] ${bookingReason.trim() || 'Scheduled surgical procedure and pre-operative clinical evaluation.'}`;

      await appointmentAPI.bookAppointment({
        doctorId: bookingDoctorId,
        date: bookingDate,
        time: bookingTime,
        reason: compositeReason,
        hospitalId: chosenDoc?.hospital_id || chosenDoc?.hospitalId,
      });

      setShowBookingModal(false);
      setBookingReason('');
      setSuccessMsg(`Surgery request for "${finalSurgeryName}" submitted to Dr. ${chosenDoc?.name || 'the surgeon'}! Pre-surgery checklist, post-op monitoring, and private chat are now active.`);
      setTimeout(() => setSuccessMsg(''), 8000);
      await fetchCarePlans();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to request surgery appointment.');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleQuickPhotoSubmit = async (e) => {
    e.preventDefault();
    if (!activePlan) return;
    if (!quickPhotoFiles.length) {
      alert('Please select at least one photo or video to upload.');
      return;
    }
    try {
      setSubmittingQuickPhoto(true);
      const updated = await surgeryCareAPI.submitRecoveryUpdate(activePlan.id, {
        feeling: quickPhotoNote.trim() || 'Uploaded wound/recovery photo check-in',
        painScore: Number(quickPainScore),
        temperature: Number(quickTemperature) || 98.6,
        files: quickPhotoFiles,
      });
      setActivePlan(updated);
      setShowQuickPhotoModal(false);
      setQuickPhotoFiles([]);
      setQuickPhotoNote('');
      setActiveTab('POST_SURGERY');
      setSuccessMsg('Wound photo and check-in logged and sent to your surgeon!');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to submit recovery photo.');
    } finally {
      setSubmittingQuickPhoto(false);
    }
  };

  const fetchCarePlans = async () => {
    try {
      setLoading(true);
      const plans = await surgeryCareAPI.getPatientCarePlans();
      setCarePlans(plans);
      if (plans.length > 0) {
        const found = paramCareId ? plans.find((p) => p.id === paramCareId) : plans[0];
        const selected = found || plans[0];
        setActivePlan(selected);
        if (selected.phase === 'POST_SURGERY') {
          setActiveTab('POST_SURGERY');
        } else {
          setActiveTab('PRE_SURGERY');
        }
      }
    } catch (err) {
      console.error('Error fetching surgical care plans:', err);
      setError('Failed to load surgical care plans.');
    } finally {
      setLoading(false);
    }
  };


  // Poll chat when chat tab is active
  useEffect(() => {
    let interval;
    if (activePlan && activeTab === 'CHAT') {
      loadConversationAndMessages();
      interval = setInterval(() => {
        pollMessages();
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [activePlan, activeTab]);

  const loadConversationAndMessages = async () => {
    if (!activePlan) return;
    try {
      const conv = await chatCareAPI.getCareConversation(activePlan.id);
      setConversation(conv);
      const msgs = await chatCareAPI.getMessages(conv.id);
      setMessages(msgs);
      scrollToBottom();
    } catch (err) {
      console.error('Error loading chat:', err);
    }
  };

  const pollMessages = async () => {
    if (!conversation) return;
    try {
      const msgs = await chatCareAPI.getMessages(conversation.id);
      setMessages(msgs);
    } catch (err) {
      // silent background poll error
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  // Condition submission handler
  const handleFileUpload = async (e, targetSetter) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setUploading(true);
    try {
      const uploadedMetas = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        const type = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'document';
        formData.append('file_type', type);
        const meta = await surgeryCareAPI.uploadMedia(formData);
        uploadedMetas.push(meta);
      }
      targetSetter((prev) => [...prev, ...uploadedMetas]);
    } catch (err) {
      alert('Failed to upload file. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitCondition = async (e) => {
    e.preventDefault();
    if (!selectedCondition || !activePlan) return;
    try {
      setUploading(true);
      const updated = await surgeryCareAPI.submitCondition(activePlan.id, selectedCondition.conditionId, {
        note: submissionNote,
        files: selectedFiles,
      });
      setActivePlan(updated);
      setSelectedCondition(null);
      setSubmissionNote('');
      setSelectedFiles([]);
      setSuccessMsg('Your pre-surgery information was submitted for doctor review.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to submit condition information.');
    } finally {
      setUploading(false);
    }
  };

  // Post-surgery recovery update submission
  const handlePostSurgeryUpdate = async (e) => {
    e.preventDefault();
    if (!activePlan) return;
    try {
      setSubmittingRecovery(true);
      const updated = await surgeryCareAPI.submitRecoveryUpdate(activePlan.id, {
        feeling: feeling.trim(),
        problems: problems.trim() || undefined,
        painScore: Number(painScore),
        temperature: Number(temperature),
        files: recoveryFiles,
      });
      setActivePlan(updated);
      setFeeling('');
      setProblems('');
      setRecoveryFiles([]);
      setSuccessMsg('Recovery update logged and sent to your attending surgeon.');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to submit recovery update.');
    } finally {
      setSubmittingRecovery(false);
    }
  };

  // Chat message send handler
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!conversation || (!newMessage.trim() && !chatAttachments.length)) return;
    try {
      setSendingMsg(true);
      const sent = await chatCareAPI.sendMessage(conversation.id, {
        message: newMessage.trim() || 'Sent attachment.',
        attachments: chatAttachments,
      });
      setMessages((prev) => [...prev, sent]);
      setNewMessage('');
      setChatAttachments([]);
      scrollToBottom();
    } catch (err) {
      alert('Failed to send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleFetchAiSummary = async () => {
    if (!conversation) return;
    try {
      setLoadingAi(true);
      const summary = await chatCareAPI.getAISummary(conversation.id);
      setAiSummary(summary);
    } catch (err) {
      alert('Failed to generate AI summary.');
    } finally {
      setLoadingAi(false);
    }
  };

  // Render Quick Photo Upload Modal
  const renderQuickPhotoModal = () => {
    if (!showQuickPhotoModal) return null;
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <span className="text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                Photo & Video Upload
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-1">Upload Wound or Recovery Photo</h3>
              <p className="text-xs text-slate-500">
                Attach wound or surgical incision photos for Dr. {activePlan?.doctorName} to review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowQuickPhotoModal(false)}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleQuickPhotoSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Select Photo or Video *
              </label>
              <label className="w-full border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 rounded-2xl p-5 text-center cursor-pointer text-xs text-slate-700 transition-all flex flex-col items-center justify-center gap-2">
                <Camera className="w-8 h-8 text-emerald-600" />
                <span className="font-bold text-emerald-950">
                  {uploading ? 'Processing Image...' : 'Click to Choose Photo or Video'}
                </span>
                <span className="text-[11px] text-slate-500">Supports PNG, JPG, JPEG, MP4</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={(e) => handleFileUpload(e, setQuickPhotoFiles)}
                  className="hidden"
                />
              </label>

              {quickPhotoFiles.length > 0 && (
                <div className="flex flex-wrap gap-2.5 mt-3">
                  {quickPhotoFiles.map((f) => (
                    <div
                      key={f.fileId}
                      className="relative border border-slate-200 rounded-xl overflow-hidden bg-slate-50 p-1.5 flex flex-col items-center shadow-sm"
                    >
                      {f.fileType === 'image' ? (
                        <img
                          src={getMediaUrl(f.fileUrl)}
                          alt={f.fileName}
                          className="w-20 h-20 object-cover rounded-lg border border-slate-200"
                        />
                      ) : (
                        <div className="w-20 h-20 bg-slate-200 rounded-lg flex items-center justify-center text-slate-600">
                          <Video className="w-6 h-6" />
                        </div>
                      )}
                      <span className="text-[10px] text-slate-600 font-medium truncate max-w-[80px] mt-1">
                        {f.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuickPhotoFiles((prev) => prev.filter((p) => p.fileId !== f.fileId))}
                        className="absolute top-1 right-1 bg-slate-900/80 hover:bg-rose-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-[10px] transition-colors"
                        title="Remove"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Clinical Note / Description
              </label>
              <textarea
                rows={2}
                value={quickPhotoNote}
                onChange={(e) => setQuickPhotoNote(e.target.value)}
                placeholder="e.g. Incision looks clean, no discharge or severe swelling."
                className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Pain Score: <span className="text-emerald-700 font-black">{quickPainScore}/10</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={quickPainScore}
                  onChange={(e) => setQuickPainScore(e.target.value)}
                  className="w-full accent-emerald-600 cursor-pointer mt-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Body Temp (°F)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={quickTemperature}
                  onChange={(e) => setQuickTemperature(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowQuickPhotoModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingQuickPhoto || uploading || !quickPhotoFiles.length}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{submittingQuickPhoto ? 'Uploading...' : 'Upload & Send to Doctor'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // Render Surgery Booking Modal
  const renderBookingModal = () => {
    if (!showBookingModal) return null;
    return (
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
              onClick={() => setShowBookingModal(false)}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleBookSurgeryAppointment} className="space-y-4">
            {/* Surgeon Selection */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Attending Surgeon / Specialist *
              </label>
              <select
                required
                value={bookingDoctorId}
                onChange={(e) => setBookingDoctorId(e.target.value)}
                className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-emerald-500"
              >
                {availableDoctors.map((doc) => (
                  <option key={doc.id || doc._id} value={doc.id || doc._id}>
                    {doc.name} — {doc.specialization} ({doc.hospital || 'Hospital'})
                  </option>
                ))}
              </select>
            </div>

            {/* Surgery Name Selection */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Surgical Procedure *
              </label>
              <select
                value={bookingSurgeryName}
                onChange={(e) => setBookingSurgeryName(e.target.value)}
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

              {bookingSurgeryName === 'Other / Custom Procedure' && (
                <input
                  type="text"
                  required
                  value={bookingCustomSurgery}
                  onChange={(e) => setBookingCustomSurgery(e.target.value)}
                  placeholder="Enter surgical procedure name..."
                  className="mt-2 w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500"
                />
              )}
            </div>

            {/* Date & Time Slot */}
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
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Preferred Time Slot *
                </label>
                <select
                  value={bookingTime}
                  onChange={(e) => setBookingTime(e.target.value)}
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

            {/* Reason / Symptoms */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Clinical Reason / Patient History
              </label>
              <textarea
                rows={3}
                value={bookingReason}
                onChange={(e) => setBookingReason(e.target.value)}
                placeholder="e.g. Diagnosed severe LAD artery stenosis; scheduled for catheterization and stent placement."
                className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="p-3 bg-teal-50 border border-teal-200 rounded-2xl text-[11px] text-teal-900 leading-relaxed">
              <strong>Note:</strong> Surgery requests require attending surgeon review and acceptance. Once accepted, your Pre-Surgery Verification checklist will automatically become active here.
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingBooking}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{submittingBooking ? 'Submitting Request...' : 'Submit Surgery Request'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-emerald-600 mb-3" />
        <p className="font-semibold text-sm">Loading your surgical care workspace...</p>
      </div>
    );
  }

  if (!carePlans.length) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        {successMsg && (
          <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
        <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-12 text-center shadow-xl shadow-slate-200/50">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-100">
            <Activity className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">No Active Surgical Care Plans</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto mb-6">
            Book a surgical procedure with a specialist physician below, or track an existing appointment.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowBookingModal(true)}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-600/20 flex items-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              <span>Book Surgery Appointment</span>
            </button>
            <Link
              to="/appointments"
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all"
            >
              View My Appointments
            </Link>
            <Link
              to="/doctors"
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all"
            >
              Find a Surgeon
            </Link>
          </div>
        </div>

        {renderBookingModal()}
      </div>
    );
  }


  // Helper for readiness status badges
  const renderReadinessBadge = (status) => {
    switch (status) {
      case 'READY_FOR_SURGERY':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Ready for Surgery
          </span>
        );
      case 'NEEDS_ATTENTION':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold rounded-full">
            <AlertTriangle className="w-3.5 h-3.5" />
            Needs Attention (Doctor Review)
          </span>
        );
      case 'NOT_READY':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-full">
            <XCircle className="w-3.5 h-3.5" />
            Not Ready
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold rounded-full">
            <Clock className="w-3.5 h-3.5" />
            Pending Doctor Review
          </span>
        );
    }
  };

  const confirmedConditionsCount = activePlan?.conditions?.filter(
    (c) => c.status === 'CONFIRMED' || c.status === 'NOT_APPLICABLE'
  ).length || 0;
  const totalConditions = activePlan?.conditions?.length || 0;
  const progressPercent = totalConditions ? Math.round((confirmedConditionsCount / totalConditions) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Notifications */}
      {error && <Alert type="error" message={error} onClose={() => setError('')} />}
      {successMsg && <Alert type="success" message={successMsg} onClose={() => setSuccessMsg('')} />}

      {/* Emergency Notice Banner */}
      <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-xs text-rose-800">
        <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
        <p className="leading-relaxed">
          <strong className="font-bold">Medical Safety Notice:</strong> If you are experiencing sudden acute chest pain, shortness of breath, heavy surgical site bleeding, or high fever, please seek immediate emergency trauma care or dial <span className="font-bold underline">112 / 108</span> immediately. Do not rely solely on asynchronous chat for urgent life-threatening events.
        </p>
      </div>

      {/* Case Header Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                {activePlan.phase === 'POST_SURGERY' ? 'Phase: Post-Surgery Monitoring' : 'Phase: Pre-Surgery Verification'}
              </span>
              {renderReadinessBadge(activePlan.readinessStatus)}
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              {activePlan.surgeryName}
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-2">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Scheduled: <strong className="text-slate-700">{activePlan.surgeryDate}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <Stethoscope className="w-3.5 h-3.5 text-slate-400" />
                Surgeon: <strong className="text-slate-700">{activePlan.doctorName}</strong> ({activePlan.doctorSpecialization})
              </span>
              <span className="flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-slate-400" />
                {activePlan.doctorHospital}
              </span>
            </div>
          </div>

          {/* Header Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setQuickPhotoFiles([]);
                setQuickPhotoNote('');
                setShowQuickPhotoModal(true);
              }}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-600/20 flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              <span>Upload Wound Photo</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBookingModal(true)}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              <span>Book Surgery Appointment</span>
            </button>

            {/* Multiple Plan Selector if patient has more than 1 */}
            {carePlans.length > 1 && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-500 uppercase">Case:</label>
                <select
                  value={activePlan.id}
                  onChange={(e) => {
                    const sel = carePlans.find((p) => p.id === e.target.value);
                    if (sel) setActivePlan(sel);
                  }}
                  className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
                >
                  {carePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.surgeryName} ({p.surgeryDate})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>


        {/* Doctor Clinical Notes on Readiness */}
        {activePlan.readinessDoctorNote && (
          <div className="mt-4 p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 flex items-start gap-3">
            <Stethoscope className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
            <div>
              <strong className="font-bold">Attending Surgeon Note:</strong>
              <p className="mt-0.5 text-indigo-800 leading-relaxed">{activePlan.readinessDoctorNote}</p>
              {activePlan.readyAt && (
                <span className="text-[10px] text-indigo-500 mt-1 block">
                  Confirmed on: {new Date(activePlan.readyAt).toLocaleString()}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 mt-6 border-b border-slate-100 pb-px">
          <button
            type="button"
            onClick={() => setActiveTab('PRE_SURGERY')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'PRE_SURGERY'
                ? 'bg-slate-900 text-white shadow-md'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Pre-Surgery Checklist</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              activeTab === 'PRE_SURGERY' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}>
              {confirmedConditionsCount}/{totalConditions}
            </span>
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
            <span>Post-Surgery Monitoring</span>
            {activePlan.phase === 'POST_SURGERY' && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('CHAT')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'CHAT'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Private Surgeon Chat</span>
            {activePlan.unreadMessagesCount > 0 && (
              <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                {activePlan.unreadMessagesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ================= TAB 1: PRE-SURGERY CHECKLIST ================= */}
      {activeTab === 'PRE_SURGERY' && (
        <div className="space-y-6">
          {/* Progress Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Pre-Operative Clearance Progress</h3>
                <p className="text-xs text-slate-500">
                  All surgery-specific checks defined by your surgeon must be confirmed before the procedure.
                </p>
              </div>
              <span className="text-base font-black text-slate-900">{progressPercent}%</span>
            </div>
            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Doctor Instructions if present */}
          {activePlan.doctorInstructions && (
            <div className="p-5 bg-amber-50/70 border border-amber-200 rounded-3xl text-xs text-amber-900">
              <h4 className="font-bold uppercase tracking-wider text-[11px] text-amber-800 mb-1">
                Surgeon's Pre-Operative Preparation Guidance:
              </h4>
              <p className="leading-relaxed text-amber-900">{activePlan.doctorInstructions}</p>
            </div>
          )}

          {/* Condition Cards */}
          <div className="grid grid-cols-1 gap-4">
            {activePlan.conditions?.map((c) => {
              const isConfirmed = c.status === 'CONFIRMED' || c.status === 'NOT_APPLICABLE';
              const isSubmitted = c.status === 'SUBMITTED';
              const needsAttention = c.status === 'NEEDS_ATTENTION';

              return (
                <div
                  key={c.conditionId}
                  className={`bg-white rounded-2xl border p-5 transition-all ${
                    isConfirmed
                      ? 'border-emerald-200 bg-emerald-50/20'
                      : needsAttention
                      ? 'border-amber-300 bg-amber-50/20'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{c.title}</span>
                        {c.is_required && (
                          <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-semibold uppercase">
                            Required
                          </span>
                        )}
                      </div>
                      {c.description && <p className="text-xs text-slate-500">{c.description}</p>}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isConfirmed && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed by Doctor
                        </span>
                      )}
                      {isSubmitted && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-100 px-2.5 py-1 rounded-lg">
                          <Clock className="w-3.5 h-3.5" /> Under Review
                        </span>
                      )}
                      {needsAttention && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg">
                          <AlertTriangle className="w-3.5 h-3.5" /> Needs Attention
                        </span>
                      )}
                      {c.status === 'PENDING' && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                          <Clock className="w-3.5 h-3.5" /> Action Required
                        </span>
                      )}

                      {!isConfirmed && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCondition(c);
                            setSubmissionNote(c.patientSubmission?.note || '');
                            setSelectedFiles(c.patientSubmission?.files || []);
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all"
                        >
                          {c.patientSubmission ? 'Update Submission' : 'Submit Details'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Doctor Feedback Note */}
                  {c.doctorNote && (
                    <div className="mt-3 p-3 bg-indigo-50 border border-indigo-100 rounded-xl text-xs text-indigo-900">
                      <strong className="font-semibold">Doctor Feedback:</strong> {c.doctorNote}
                    </div>
                  )}

                  {/* Previous patient submission summary */}
                  {c.patientSubmission && (
                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                      {c.patientSubmission.note && (
                        <p className="italic text-slate-700">"{c.patientSubmission.note}"</p>
                      )}
                      {c.patientSubmission.files?.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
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
                                    className="w-16 h-16 object-cover rounded-lg border border-slate-200 shadow-sm group-hover:scale-105 transition-transform"
                                  />
                                </a>
                              )}
                              <a
                                href={getMediaUrl(f.fileUrl)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] bg-white border border-slate-200 px-2 py-0.5 rounded-md text-emerald-700 hover:underline"
                              >
                                <FileText className="w-3 h-3 text-slate-400" />
                                {f.fileName}
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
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
        <div className="space-y-6">
          {activePlan.phase !== 'POST_SURGERY' && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 flex items-start gap-3 shadow-sm">
              <Clock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <strong className="font-bold">Surgery In Pre-Operative Preparation</strong>
                <p className="mt-0.5 text-amber-800 leading-relaxed">
                  Your procedure is scheduled for {activePlan.surgeryDate}. You can record baseline recovery check-ins and upload preliminary wound or site photos below anytime.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Daily Check-in Form */}
            <div className="lg:col-span-1 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Post-Surgery Daily Check-In</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send real-time updates and wound photos directly to Dr. {activePlan.doctorName}.
                </p>
              </div>

              <form onSubmit={handlePostSurgeryUpdate} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    How are you feeling today? *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={feeling}
                    onChange={(e) => setFeeling(e.target.value)}
                    placeholder="e.g. Mild pain around incision, able to walk short distances..."
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Any problems or symptoms?
                  </label>
                  <textarea
                    rows={2}
                    value={problems}
                    onChange={(e) => setProblems(e.target.value)}
                    placeholder="e.g. Slight dizziness, localized swelling, nausea..."
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700 mb-1">
                    <span>Pain Score (0 to 10)</span>
                    <span className="text-emerald-700 font-black">{painScore}/10</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={painScore}
                    onChange={(e) => setPainScore(e.target.value)}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Body Temperature (°F)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="92.0"
                    max="108.0"
                    value={temperature}
                    onChange={(e) => setTemperature(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Media Upload (Photos/Videos) with Thumbnail Previews */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-emerald-600" />
                      Upload Wound Photo / Video
                    </span>
                    {uploading && <span className="text-[10px] text-emerald-600 font-semibold animate-pulse">Uploading...</span>}
                  </label>
                  <label className="w-full border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50/80 rounded-2xl p-4 text-center cursor-pointer text-xs text-slate-700 transition-all flex flex-col items-center justify-center gap-2 group">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm">
                      <Camera className="w-5 h-5" />
                    </div>
                    <span className="font-bold text-emerald-950">
                      {uploading ? 'Processing Image...' : 'Click to Upload Wound Photo or Video'}
                    </span>
                    <span className="text-[11px] text-slate-500">Supports JPG, PNG, WEBP, MP4</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      multiple
                      onChange={(e) => handleFileUpload(e, setRecoveryFiles)}
                      className="hidden"
                    />
                  </label>

                  {recoveryFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2.5 mt-3">
                      {recoveryFiles.map((f) => (
                        <div
                          key={f.fileId}
                          className="relative group border border-slate-200 rounded-xl overflow-hidden bg-slate-50 p-1.5 flex flex-col items-center shadow-sm"
                        >
                          {f.fileType === 'image' ? (
                            <img
                              src={getMediaUrl(f.fileUrl)}
                              alt={f.fileName}
                              className="w-20 h-20 object-cover rounded-lg border border-slate-200"
                            />
                          ) : (
                            <div className="w-20 h-20 bg-slate-200 rounded-lg flex items-center justify-center text-slate-600">
                              <Video className="w-6 h-6" />
                            </div>
                          )}
                          <span className="text-[10px] text-slate-600 font-medium truncate max-w-[80px] mt-1">
                            {f.fileName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setRecoveryFiles((prev) => prev.filter((p) => p.fileId !== f.fileId))}
                            className="absolute top-1 right-1 bg-slate-900/80 hover:bg-rose-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-[10px] transition-colors"
                            title="Remove"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>


                  <button
                    type="submit"
                    disabled={submittingRecovery || uploading}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2"
                  >
                    {submittingRecovery ? 'Sending Update...' : 'Send Recovery Update'}
                  </button>
                </form>
              </div>

              {/* Recovery History Feed */}
              <div className="lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Recovery Updates History</h3>
                  <span className="text-xs text-slate-500">
                    {activePlan.recoveryUpdates?.length || 0} check-ins logged
                  </span>
                </div>

                {!activePlan.recoveryUpdates?.length ? (
                  <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-slate-500 text-xs">
                    No recovery updates logged yet. Use the form on the left to submit your first post-surgery status.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activePlan.recoveryUpdates.map((u) => (
                      <div key={u.updateId} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800">
                            Check-in on {new Date(u.createdAt).toLocaleDateString()} at {new Date(u.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <div className="flex items-center gap-2">
                            {u.painScore !== null && (
                              <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md font-bold text-[11px]">
                                Pain: {u.painScore}/10
                              </span>
                            )}
                            {u.temperature && (
                              <span className="bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md font-bold text-[11px]">
                                {u.temperature}°F
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed font-medium">"{u.feeling}"</p>

                        {u.problems && (
                          <div className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                            <strong>Reported Symptoms:</strong> {u.problems}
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
                                      className="w-32 h-32 object-cover rounded-xl border border-slate-200 shadow-sm group-hover:scale-105 transition-transform"
                                    />
                                  </a>
                                )}
                                <a
                                  href={getMediaUrl(f.fileUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-xl text-indigo-700 font-semibold transition-colors"
                                >
                                  {f.fileType === 'video' ? <Video className="w-3.5 h-3.5" /> : <Image className="w-3.5 h-3.5" />}
                                  View Attached {f.fileType} ({f.fileName})
                                </a>
                              </div>
                            ))}
                          </div>
                        )}

                        {u.doctorFeedback && (
                          <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl text-xs text-indigo-900">
                            <strong>Doctor's Guidance:</strong> {u.doctorFeedback}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}


      {/* ================= TAB 3: PRIVATE DOCTOR-PATIENT CHAT ================= */}
      {activeTab === 'CHAT' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[700px]">
          {/* Chat Header */}
          <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center font-bold text-white shadow-md">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <span>Dr. {activePlan.doctorName}</span>
                  <span className="text-[10px] bg-emerald-500/30 text-emerald-200 border border-emerald-400/30 px-2 py-0.2 rounded-full font-medium">
                    Attending Surgeon
                  </span>
                </h3>
                <p className="text-[11px] text-slate-300">
                  Private & Encrypted 1-on-1 Medical Conversation • {activePlan.surgeryName}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFetchAiSummary}
              disabled={loadingAi}
              className="text-xs bg-indigo-600/50 hover:bg-indigo-600 border border-indigo-400/40 text-indigo-100 px-3 py-1.5 rounded-xl font-semibold transition-all flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loadingAi ? 'Synthesizing...' : 'AI Summary'}
            </button>
          </div>

          {/* AI Clinical Summary Drawer if open */}
          {aiSummary && (
            <div className="p-4 bg-indigo-50/90 border-b border-indigo-100 text-xs text-indigo-950 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-[11px] text-indigo-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  Clinical Overview Digest
                </span>
                <button
                  type="button"
                  onClick={() => setAiSummary(null)}
                  className="text-indigo-600 hover:text-indigo-800 font-bold"
                >
                  ✕
                </button>
              </div>
              <p className="whitespace-pre-line leading-relaxed text-indigo-900">{aiSummary.summary}</p>
              <span className="text-[10px] text-indigo-500 italic block">{aiSummary.disclaimer}</span>
            </div>
          )}

          {/* Message Thread */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-3 bg-slate-50/50">
            {messages.map((m) => {
              const isMe = m.senderRole === 'patient';
              const isSystem = m.senderRole === 'system';

              if (isSystem) {
                return (
                  <div key={m.id} className="max-w-xl mx-auto p-3 bg-amber-50/90 border border-amber-200 rounded-2xl text-xs text-amber-900 text-center space-y-1 my-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 mx-auto" />
                    <p className="whitespace-pre-line leading-relaxed">{m.message}</p>
                  </div>
                );
              }

              return (
                <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-md sm:max-w-lg p-3.5 rounded-2xl text-xs space-y-2 shadow-sm ${
                      isMe
                        ? 'bg-emerald-600 text-white rounded-br-none'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[10px] opacity-80 mb-0.5">
                      <span className="font-bold">{isMe ? 'You' : `Dr. ${m.senderName}`}</span>
                      <span>
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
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
                              isMe ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-slate-100 text-indigo-700 hover:bg-slate-200'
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

          {/* Chat Input Bar */}
          <form onSubmit={handleSendMessage} className="p-3 sm:p-4 bg-white border-t border-slate-200 space-y-2">
            {chatAttachments.length > 0 && (
              <div className="flex flex-wrap gap-2 pb-2">
                {chatAttachments.map((a) => (
                  <span
                    key={a.fileId}
                    className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md flex items-center gap-1"
                  >
                    {a.fileName}
                    <button
                      type="button"
                      onClick={() => setChatAttachments((prev) => prev.filter((p) => p.fileId !== a.fileId))}
                      className="text-slate-400 hover:text-slate-600 font-bold ml-1"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <label className="p-2.5 text-slate-400 hover:text-emerald-600 cursor-pointer rounded-xl hover:bg-slate-50 transition-colors">
                <Image className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/*,video/*,application/pdf"
                  multiple
                  onChange={(e) => handleFileUpload(e, setChatAttachments)}
                  className="hidden"
                />
              </label>

              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Type private message to your surgeon..."
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />

              <button
                type="submit"
                disabled={sendingMsg || uploading || (!newMessage.trim() && !chatAttachments.length)}
                className="p-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl shadow-md transition-all"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Condition Submission Modal */}
      {selectedCondition && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl">
            <div>
              <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-full font-bold uppercase">
                Submit Required Pre-Op Information
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-1">{selectedCondition.title}</h3>
              {selectedCondition.description && (
                <p className="text-xs text-slate-500 mt-0.5">{selectedCondition.description}</p>
              )}
            </div>

            <form onSubmit={handleSubmitCondition} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Confirmation Notes / Details
                </label>
                <textarea
                  rows={3}
                  value={submissionNote}
                  onChange={(e) => setSubmissionNote(e.target.value)}
                  placeholder="e.g. Completed fasting as directed; Blood lab test results attached below..."
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Upload Diagnostic Photo, Scan or Lab Report</span>
                </label>
                <label className="w-full border border-dashed border-slate-300 hover:border-emerald-500 rounded-xl p-3 text-center cursor-pointer text-xs text-slate-600 transition-colors flex items-center justify-center gap-2">
                  <Upload className="w-4 h-4 text-slate-400" />
                  <span>{uploading ? 'Uploading...' : 'Choose Photo, Scan or PDF'}</span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,image/*"
                    onChange={(e) => handleFileUpload(e, setSelectedFiles)}
                    className="hidden"
                  />
                </label>

                {selectedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {selectedFiles.map((f) => (
                      <span
                        key={f.fileId}
                        className="text-[11px] bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md flex items-center gap-1.5"
                      >
                        <FileText className="w-3 h-3 text-emerald-600" />
                        {f.fileName}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedCondition(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md"
                >
                  Submit for Doctor Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modals */}
      {renderQuickPhotoModal()}
      {renderBookingModal()}
    </div>

  );
};

export default SurgeryCarePage;
