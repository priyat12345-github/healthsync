import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  ClipboardCheck, 
  Calendar, 
  User, 
  Building2, 
  FileText, 
  CheckCircle2, 
  ShieldAlert, 
  Plus, 
  HeartPulse 
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { surgeryAPI } from '../services/api';
import { getLocalDateStr, validateFutureDate } from '../utils/dateValidation';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';
import Modal from '../components/Modal';

export const PreSurgeryPage = () => {
  const [surgeries, setSurgeries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    surgery_type: 'Laparoscopic Cholecystectomy',
    surgery_date: getLocalDateStr(3),
    doctor_name: 'Dr. Sarah Jenkins, MD',
    hospital_name: 'Metro General Hospital',
    doctor_instructions: 'No solid food after 10:00 PM the night prior. Discontinue blood thinners 5 days before as directed.'
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadSurgeries();
  }, []);

  const loadSurgeries = async () => {
    try {
      setLoading(true);
      const res = await surgeryAPI.listSurgeries();
      setSurgeries(res);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch surgery care plans.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSurgery = async (e) => {
    e.preventDefault();
    const dateErr = validateFutureDate(formData.surgery_date, 'surgery', 365);
    if (dateErr) {
      setError(dateErr);
      return;
    }
    try {
      setSubmitting(true);
      setError('');
      await surgeryAPI.createSurgery(formData);
      setSuccess('Pre-surgery care timeline registered successfully.');
      setIsCreateModalOpen(false);
      await loadSurgeries();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create surgery plan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleChecklist = async (surgeryId, itemId, currentStatus) => {
    try {
      await surgeryAPI.toggleChecklist(surgeryId, itemId, !currentStatus);
      await loadSurgeries();
    } catch (err) {
      setError('Could not update checklist state.');
    }
  };

  return (
    <DashboardLayout
      title="Pre-Surgery Care & Preparation"
      subtitle="Structured preparation checklists, doctor instructions, and appointment timelines"
      actions={
        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          New Surgery Plan
        </button>
      }
    >
      <div className="space-y-6">
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {loading ? (
          <div className="py-12 flex justify-center">
            <LoadingSpinner size="lg" text="Loading surgery plans..." />
          </div>
        ) : surgeries.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <ClipboardCheck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-slate-800 text-base">No Active Surgery Plans</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Register an upcoming surgery to track doctor preparation checklists and clinical reminders.
            </p>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="mt-4 px-4 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl"
            >
              Create Surgery Plan
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {surgeries.map((surg) => {
              const completedCount = surg.checklist.filter(c => c.completed).length;
              const percent = Math.round((completedCount / (surg.checklist.length || 1)) * 100);

              return (
                <div key={surg.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-100">
                    <div>
                      <span className="text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-md">
                        Upcoming Procedure
                      </span>
                      <h3 className="text-xl font-extrabold text-slate-900 mt-1">{surg.surgery_type}</h3>
                      <p className="text-xs text-slate-500">
                        Physician: <strong className="text-slate-700">{surg.doctor_name}</strong> • {surg.hospital_name}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-xs text-slate-400 block">Scheduled Date</span>
                        <span className="text-sm font-bold text-slate-800">{surg.surgery_date}</span>
                      </div>
                      <Link
                        to="/post-surgery"
                        className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <HeartPulse className="w-4 h-4" />
                        Post-Op Vitals
                      </Link>
                    </div>
                  </div>

                  {/* Doctor Provided Instructions */}
                  {surg.doctor_instructions && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        Instructions Provided by Doctor
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {surg.doctor_instructions}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-2">
                        * HealthSync displays instructions directly as recorded from your care team. Never alter medication doses without physician confirmation.
                      </p>
                    </div>
                  )}

                  {/* Preparation Checklist */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Preparation Checklist ({completedCount}/{surg.checklist.length} completed)
                      </h4>
                      <span className="text-xs font-bold text-emerald-700">{percent}%</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-100 rounded-full h-2 mb-4 overflow-hidden">
                      <div
                        className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>

                    <div className="space-y-2">
                      {surg.checklist.map((item) => (
                        <label
                          key={item.id}
                          className={`flex items-center gap-3 p-3 rounded-xl border text-xs sm:text-sm cursor-pointer transition-all ${
                            item.completed
                              ? 'bg-emerald-50/50 border-emerald-200 text-slate-700 line-through'
                              : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={item.completed}
                            onChange={() => handleToggleChecklist(surg.id, item.id, item.completed)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                          />
                          <span className="font-medium">{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: New Surgery Plan */}
        <Modal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          title="Create Pre-Surgery Care Timeline"
        >
          <form onSubmit={handleCreateSurgery} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Surgery / Procedure Type *
              </label>
              <input
                type="text"
                required
                value={formData.surgery_type}
                onChange={(e) => setFormData({ ...formData, surgery_type: e.target.value })}
                placeholder="e.g. Knee Arthroscopy, Appendix Removal"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  min={getLocalDateStr(0)}
                  max={getLocalDateStr(365)}
                  value={formData.surgery_date}
                  onChange={(e) => setFormData({ ...formData, surgery_date: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Surgeon Name *</label>
                <input
                  type="text"
                  required
                  value={formData.doctor_name}
                  onChange={(e) => setFormData({ ...formData, doctor_name: e.target.value })}
                  placeholder="Dr. Specialist"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hospital / Clinic *</label>
              <input
                type="text"
                required
                value={formData.hospital_name}
                onChange={(e) => setFormData({ ...formData, hospital_name: e.target.value })}
                placeholder="Metro General Hospital"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Doctor's Special Instructions
              </label>
              <textarea
                rows={3}
                value={formData.doctor_instructions}
                onChange={(e) => setFormData({ ...formData, doctor_instructions: e.target.value })}
                placeholder="Enter fasting guidelines, tests required, or physician preparation rules..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="px-3.5 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold"
              >
                {submitting ? 'Creating...' : 'Save Surgery Care Plan'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default PreSurgeryPage;
