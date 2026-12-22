import React, { useState, useEffect } from 'react';
import { 
  HeartPulse, 
  Plus, 
  Activity, 
  AlertTriangle, 
  Calendar, 
  Thermometer, 
  CheckCircle2, 
  ShieldAlert,
  Flame
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { surgeryAPI } from '../services/api';
import HealthChart from '../components/HealthChart';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';
import Modal from '../components/Modal';

export const PostSurgeryPage = () => {
  const [surgeries, setSurgeries] = useState([]);
  const [selectedSurgeryId, setSelectedSurgeryId] = useState('');
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);

  // Health Log Form
  const [painLevel, setPainLevel] = useState(4);
  const [temperature, setTemperature] = useState(98.6);
  const [medicationTaken, setMedicationTaken] = useState(true);
  const [notes, setNotes] = useState('Feeling noticeably better today, resting comfortably.');
  const [selectedSymptoms, setSelectedSymptoms] = useState(['Mild swelling']);
  const [submitting, setSubmitting] = useState(false);

  const symptomOptions = [
    'Mild swelling',
    'Localized tenderness',
    'Low appetite',
    'Fatigue',
    'Nausea',
    'Incision redness',
    'Sharp acute pain',
    'Fever/Chills'
  ];

  useEffect(() => {
    loadInitial();
  }, []);

  const loadInitial = async () => {
    try {
      setLoading(true);
      const res = await surgeryAPI.listSurgeries();
      setSurgeries(res);
      if (res.length > 0) {
        const firstId = res[0].id;
        setSelectedSurgeryId(firstId);
        await loadLogs(firstId);
      } else {
        const allLogs = await surgeryAPI.getAllHealthLogs();
        setLogs(allLogs);
      }
    } catch (err) {
      console.error(err);
      setError('Failed to load post-surgery monitoring.');
    } finally {
      setLoading(false);
    }
  };

  const loadLogs = async (surgId) => {
    try {
      const res = await surgeryAPI.getHealthLogs(surgId);
      setLogs(res);
    } catch (err) {
      console.warn('Logs error:', err);
    }
  };

  const handleSelectSurgery = (id) => {
    setSelectedSurgeryId(id);
    loadLogs(id);
  };

  const handleToggleSymptom = (sym) => {
    if (selectedSymptoms.includes(sym)) {
      setSelectedSymptoms(selectedSymptoms.filter(s => s !== sym));
    } else {
      setSelectedSymptoms([...selectedSymptoms, sym]);
    }
  };

  const handleLogSubmit = async (e) => {
    e.preventDefault();
    if (!selectedSurgeryId) {
      setError('Please select or create a surgery care plan first.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      const res = await surgeryAPI.logHealth(selectedSurgeryId, {
        pain_level: parseInt(painLevel, 10),
        temperature: parseFloat(temperature),
        symptoms: selectedSymptoms,
        medication_taken: medicationTaken,
        recovery_notes: notes.trim()
      });

      if (res.warning) {
        setError(res.warning);
      } else {
        setSuccess('Recovery vitals logged successfully.');
      }
      setIsLogModalOpen(false);
      await loadLogs(selectedSurgeryId);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to submit recovery log.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Post-Surgery Vitals & Recovery"
      subtitle="Track daily pain trends, body temperature, symptom progression, and clinical warning flags"
      actions={
        <button
          onClick={() => setIsLogModalOpen(true)}
          disabled={!selectedSurgeryId}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Log Daily Vitals
        </button>
      }
    >
      <div className="space-y-6">
        {error && <Alert type="warning" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* Surgery Plan Selector */}
        {surgeries.length > 0 && (
          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
            <span className="text-xs font-bold text-slate-700">Select Monitored Procedure:</span>
            <select
              value={selectedSurgeryId}
              onChange={(e) => handleSelectSurgery(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white font-semibold text-slate-800"
            >
              {surgeries.map((s) => (
                <option key={s.id} value={s.id}>{s.surgery_type} ({s.surgery_date})</option>
              ))}
            </select>
          </div>
        )}

        {/* Trend Visualization Chart Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-slate-800 text-base">Pain Level & Vitals Trajectory</h3>
            </div>
            <span className="text-xs text-slate-400">Scale: 0 (None) to 10 (Severe)</span>
          </div>

          <HealthChart data={logs} height={240} />
        </div>

        {/* Chronological Table of Logs */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <h3 className="font-bold text-slate-900 text-base mb-4">Daily Check-in History</h3>

          {logs.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs">
              No check-ins recorded for this surgery yet. Click "Log Daily Vitals" to begin tracking.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-y border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Date / Time</th>
                    <th className="py-2.5 px-3">Pain Score</th>
                    <th className="py-2.5 px-3">Temperature</th>
                    <th className="py-2.5 px-3">Meds Taken</th>
                    <th className="py-2.5 px-3">Symptoms Reported</th>
                    <th className="py-2.5 px-3">Recovery Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 font-medium text-slate-700">
                        {new Date(log.recorded_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            log.pain_level >= 7
                              ? 'bg-rose-100 text-rose-800'
                              : log.pain_level >= 4
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {log.pain_level} / 10
                        </span>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        {log.temperature}°F
                      </td>
                      <td className="py-3 px-3">
                        {log.medication_taken ? (
                          <span className="text-emerald-700 font-semibold">Yes</span>
                        ) : (
                          <span className="text-rose-600 font-semibold">Missed</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {log.symptoms?.length > 0 ? log.symptoms.join(', ') : 'None'}
                      </td>
                      <td className="py-3 px-3 text-slate-500 max-w-xs truncate">
                        {log.recovery_notes || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal: Log Vitals */}
        <Modal
          isOpen={isLogModalOpen}
          onClose={() => setIsLogModalOpen(false)}
          title="Daily Recovery Check-In"
        >
          <form onSubmit={handleLogSubmit} className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Pain Level (0 = No pain, 10 = Severe)
                </label>
                <span className="text-xs font-bold text-rose-600">{painLevel} / 10</span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                value={painLevel}
                onChange={(e) => setPainLevel(e.target.value)}
                className="w-full accent-rose-600 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Temperature (°F)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Medication Taken?
                </label>
                <select
                  value={medicationTaken ? 'true' : 'false'}
                  onChange={(e) => setMedicationTaken(e.target.value === 'true')}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="true">Yes, as prescribed</option>
                  <option value="false">Missed dosage</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Observed Symptoms
              </label>
              <div className="flex flex-wrap gap-1.5">
                {symptomOptions.map((sym) => {
                  const active = selectedSymptoms.includes(sym);
                  return (
                    <button
                      type="button"
                      key={sym}
                      onClick={() => handleToggleSymptom(sym)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                        active
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Daily Recovery Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="How are you feeling? Note mobility, appetite, or wound status..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsLogModalOpen(false)}
                className="px-3.5 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold"
              >
                {submitting ? 'Saving...' : 'Save Daily Check-in'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default PostSurgeryPage;
