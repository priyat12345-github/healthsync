import React, { useState, useEffect } from 'react';
import { 
  Activity, 
  AlertTriangle, 
  CheckCircle2, 
  ShieldAlert, 
  ChevronRight, 
  Trash2, 
  Eye, 
  Clock, 
  Calendar,
  Sparkles,
  Info,
  HeartPulse
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { symptomAPI } from '../services/api';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';
import { useAuth } from '../context/AuthContext';

export const SymptomAnalysisPage = () => {
  const { user } = useAuth();

  const [formData, setFormData] = useState({
    symptoms: '',
    duration: '',
    age: user?.age ? String(user.age) : '',
    gender: user?.gender || 'Male',
    additional_info: ''
  });

  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState('');
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      setHistoryLoading(true);
      const res = await symptomAPI.getHistory();
      setHistory(res || []);
    } catch (err) {
      console.warn('Could not load symptom history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.symptoms.trim()) {
      errors.symptoms = 'Please describe your symptoms.';
    } else if (formData.symptoms.trim().length < 2) {
      errors.symptoms = 'Symptom description is too short.';
    }

    if (!formData.duration.trim()) {
      errors.duration = 'Please specify how long you have experienced symptoms.';
    }

    if (formData.age) {
      const numAge = parseInt(formData.age, 10);
      if (isNaN(numAge) || numAge < 1 || numAge > 125) {
        errors.age = 'Please enter a valid age between 1 and 125.';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!validateForm()) return;

    try {
      setLoading(true);
      const payload = {
        symptoms: formData.symptoms.trim(),
        duration: formData.duration.trim(),
        age: formData.age ? parseInt(formData.age, 10) : undefined,
        gender: formData.gender,
        additional_info: formData.additional_info.trim() || undefined
      };

      const res = await symptomAPI.analyzeSymptoms(payload);
      setResult(res);
      await loadHistory();
    } catch (err) {
      console.error('Symptom analysis failed:', err);
      const detail = err.response?.data?.detail || 'Unable to analyze symptoms right now. Please try again.';
      setError(detail);
    } finally {
      setLoading(false);
    }
  };

  const handleViewRecord = async (recordId) => {
    setError('');
    try {
      // Load saved analysis directly without re-querying AI
      const record = await symptomAPI.getRecord(recordId);
      setResult(record);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Failed to view record:', err);
      setError('Could not retrieve the saved symptom analysis.');
    }
  };

  const handleDeleteRecord = async (recordId) => {
    if (!window.confirm('Are you sure you want to delete this symptom record?')) return;
    try {
      await symptomAPI.deleteRecord(recordId);
      if (result && result.id === recordId) {
        setResult(null);
      }
      await loadHistory();
    } catch (err) {
      console.error('Failed to delete symptom record:', err);
      setError('Unable to delete the symptom record.');
    }
  };

  const getSeverityBadge = (severity) => {
    const s = String(severity || '').toLowerCase();
    if (s === 'high') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
          High Severity
        </span>
      );
    }
    if (s === 'moderate') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
          <Info className="w-3.5 h-3.5 text-amber-600" />
          Moderate Severity
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        Low Severity
      </span>
    );
  };

  return (
    <DashboardLayout
      title="Symptom Analysis"
      subtitle="AI-assisted educational health guidance and triage breakdown"
    >
      <div className="space-y-8">
        {error && (
          <Alert
            type="error"
            title="Analysis Notice"
            message={error}
            onClose={() => setError('')}
          />
        )}

        {/* Global Educational Disclaimer Notice */}
        <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-4 text-xs text-amber-900 flex items-start gap-3 shadow-xs">
          <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Medical Notice:</strong> HealthSync Symptom Analysis is an academic educational prototype. It does NOT provide confirmed diagnoses or medical prescriptions. If you experience severe symptoms such as crushing chest pain, difficulty breathing, or stroke symptoms, call emergency services immediately.
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Form Column */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center font-bold">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Enter Your Symptoms</h3>
                <p className="text-[11px] text-slate-500">Provide observations for educational guidance</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Symptoms Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Symptoms *
                </label>
                <textarea
                  rows={3}
                  value={formData.symptoms}
                  onChange={(e) => {
                    setFormData({ ...formData, symptoms: e.target.value });
                    if (formErrors.symptoms) setFormErrors({ ...formErrors, symptoms: '' });
                  }}
                  placeholder="e.g. Headache, mild fever and fatigue"
                  disabled={loading}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all ${
                    formErrors.symptoms ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                  }`}
                />
                {formErrors.symptoms && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{formErrors.symptoms}</p>
                )}
              </div>

              {/* Duration Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Duration *
                </label>
                <input
                  type="text"
                  value={formData.duration}
                  onChange={(e) => {
                    setFormData({ ...formData, duration: e.target.value });
                    if (formErrors.duration) setFormErrors({ ...formErrors, duration: '' });
                  }}
                  placeholder="e.g. 2 days, 1 week, 3 hours"
                  disabled={loading}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all ${
                    formErrors.duration ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                  }`}
                />
                {formErrors.duration && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{formErrors.duration}</p>
                )}
              </div>

              {/* Age and Gender Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Age
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="125"
                    value={formData.age}
                    onChange={(e) => {
                      setFormData({ ...formData, age: e.target.value });
                      if (formErrors.age) setFormErrors({ ...formErrors, age: '' });
                    }}
                    placeholder="e.g. 21"
                    disabled={loading}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all ${
                      formErrors.age ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                    }`}
                  />
                  {formErrors.age && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{formErrors.age}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Gender
                  </label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    disabled={loading}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>

              {/* Additional Information */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Additional Information (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formData.additional_info}
                  onChange={(e) => setFormData({ ...formData, additional_info: e.target.value })}
                  placeholder="e.g. Headache becomes worse in the evening, mild nausea"
                  disabled={loading}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:bg-slate-300 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-emerald-600/20 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <LoadingSpinner size="sm" text="" />
                    <span>Analyzing your symptoms...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Analyze Symptoms</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Results Column */}
          <div className="lg:col-span-7">
            {result ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6 animate-in fade-in duration-200">
                {/* Header & Severity */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-base sm:text-lg">
                      Analysis Summary
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Symptoms: <em>"{result.symptoms}"</em> ({result.duration})
                    </p>
                  </div>
                  <div>
                    {getSeverityBadge(result.analysis?.severity || result.severity)}
                  </div>
                </div>

                {/* Possible Conditions / Health Categories */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                    Possible Conditions / Categories
                  </h4>
                  <div className="space-y-2.5">
                    {((result.analysis?.possible_conditions && result.analysis.possible_conditions.length > 0)
                      ? result.analysis.possible_conditions
                      : (result.possible_causes || []).map((cause) => ({ name: cause, reason: 'Identified based on symptom profile' }))
                    ).map((cond, idx) => {
                      const condName = typeof cond === 'string' ? cond : (cond.name || 'Condition');
                      const condReason = typeof cond === 'object' ? cond.reason : null;
                      return (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 text-xs sm:text-sm"
                        >
                          <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                            <ChevronRight className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                            <span>Possible condition: <strong>{condName}</strong></span>
                          </p>
                          {condReason && (
                            <p className="text-xs text-slate-600 ml-5 mt-1 leading-relaxed">
                              {condReason}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* General Guidance */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                    General Guidance
                  </h4>
                  <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-100/80 space-y-2">
                    {Array.isArray(result.analysis?.guidance) && result.analysis.guidance.length > 0 ? (
                      result.analysis.guidance.map((g, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-700">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                          <span>{g}</span>
                        </div>
                      ))
                    ) : typeof result.analysis?.guidance === 'string' ? (
                      <p className="text-xs sm:text-sm text-slate-700">{result.analysis.guidance}</p>
                    ) : (
                      <p className="text-xs sm:text-sm text-slate-700">Follow standard rest, adequate hydration, and monitor symptoms.</p>
                    )}
                  </div>
                </div>

                {/* Warning Signs */}
                <div>
                  <h4 className="text-xs font-bold text-rose-500 uppercase tracking-wider mb-2">
                    Warning Signs to Watch
                  </h4>
                  <div className="p-4 rounded-xl bg-rose-50/50 border border-rose-100 space-y-2">
                    {(result.analysis?.warning_signs || []).map((w, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-rose-900">
                        <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Medical Attention Recommendation */}
                <div className="p-4 rounded-xl bg-sky-50/60 border border-sky-100">
                  <h4 className="text-xs font-bold text-sky-800 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <HeartPulse className="w-4 h-4 text-sky-600" />
                    Medical Attention Recommendation
                  </h4>
                  <p className="text-xs sm:text-sm text-sky-950 leading-relaxed">
                    {result.analysis?.medical_attention || "Consult a licensed healthcare professional if symptoms persist."}
                  </p>
                </div>

                {/* Educational Disclaimer */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {result.disclaimer || "This information is for general educational purposes only and is not a medical diagnosis. Consult a qualified healthcare professional for diagnosis and treatment."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-2xl bg-white p-8 text-center text-slate-400">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                  <Activity className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-slate-700 text-sm">No Active Analysis</h4>
                <p className="text-xs max-w-sm mt-1 text-slate-400 leading-relaxed">
                  Fill in your symptoms, duration, and details on the left, then click <strong>Analyze Symptoms</strong> to view your educational triage breakdown.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Previous Analyses Section */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Previous Analyses</h3>
              <p className="text-[11px] text-slate-400">Review your past symptom evaluations</p>
            </div>
            <span className="text-xs text-slate-400">{history.length} records</span>
          </div>

          {historyLoading ? (
            <div className="py-8 flex justify-center">
              <LoadingSpinner size="md" text="Loading saved records..." />
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-50" />
              <p className="font-medium">No previous symptom analyses.</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Your submitted assessments will appear here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((item) => {
                const formattedDate = item.created_at
                  ? new Date(item.created_at).toLocaleDateString(undefined, {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })
                  : 'Recent';

                const conditionsSummary = (
                  (item.analysis?.possible_conditions && item.analysis.possible_conditions.length > 0)
                    ? item.analysis.possible_conditions
                    : (item.possible_causes || [])
                )
                  .map((c) => (typeof c === 'string' ? c : (c.name || 'Condition')))
                  .slice(0, 2)
                  .join(' • ') || item.symptoms;

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 hover:border-emerald-200 transition-all flex flex-col md:flex-row justify-between items-start md:items-center gap-3 group"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {formattedDate}
                        </span>
                        {getSeverityBadge(item.analysis?.severity || item.severity)}
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                        {item.symptoms}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {conditionsSummary}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => handleViewRecord(item.id)}
                        className="px-3 py-1.5 bg-white border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-700 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>

                      <button
                        type="button"
                        title="Delete Record"
                        onClick={() => handleDeleteRecord(item.id)}
                        className="p-1.5 rounded-lg border border-transparent hover:border-rose-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default SymptomAnalysisPage;
