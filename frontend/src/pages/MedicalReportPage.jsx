import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  UploadCloud, 
  Eye, 
  CheckCircle, 
  AlertCircle, 
  ShieldAlert, 
  Trash2,
  Calendar,
  Clock,
  Sparkles,
  ChevronDown,
  ChevronUp,
  FileCheck,
  AlertTriangle,
  Info
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { reportAPI } from '../services/api';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg'
];
const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export const MedicalReportPage = () => {
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showRawOCR, setShowRawOCR] = useState(false);

  useEffect(() => {
    loadReports();
  }, []);

  const loadReports = async () => {
    try {
      setHistoryLoading(true);
      const res = await reportAPI.getHistory();
      setReports(res || []);
    } catch (err) {
      console.warn('Failed to load report history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const validateFile = (file) => {
    if (!file) {
      return 'Please choose a file to upload.';
    }

    if (file.size === 0) {
      return 'The selected file is empty. Please upload a valid medical report.';
    }

    if (file.size > MAX_FILE_SIZE) {
      return 'File size exceeds the 10 MB limit. Please upload a smaller file.';
    }

    const name = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext));
    if (!hasValidExt) {
      return 'Please upload a PDF, JPG, JPEG, or PNG medical report.';
    }

    return null;
  };

  const handleFileSelect = (e) => {
    setError('');
    setSuccessMsg('');
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      setSelectedFile(null);
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError('Please select a file first.');
      return;
    }

    const validationError = validateFile(selectedFile);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      setLoadingStep('Uploading report...');
      await new Promise((r) => setTimeout(r, 400));

      setLoadingStep('Extracting text via OCR...');
      await new Promise((r) => setTimeout(r, 600));

      setLoadingStep('Analyzing report with AI...');
      const res = await reportAPI.uploadReport(selectedFile);

      setLoadingStep('Saving report...');
      setSelectedReport(res);
      setSelectedFile(null);

      // Reset file input element
      const fileInput = document.getElementById('report-file-input');
      if (fileInput) fileInput.value = '';

      setSuccessMsg('Report analyzed and saved successfully.');
      await loadReports();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Report analysis failed:', err);
      const detail = err.response?.data?.detail || 'Unable to process this report. Please upload a clearer image or PDF.';
      setError(detail);
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  const handleViewReport = async (reportId) => {
    setError('');
    try {
      // Load saved report without re-running OCR or AI
      const record = await reportAPI.getReport(reportId);
      setSelectedReport(record);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Failed to view report:', err);
      setError('Could not retrieve the saved medical report.');
    }
  };

  const handleDeleteReport = async (reportId) => {
    if (!window.confirm('Are you sure you want to delete this medical report?')) return;
    try {
      await reportAPI.deleteReport(reportId);
      if (selectedReport && selectedReport.id === reportId) {
        setSelectedReport(null);
      }
      setSuccessMsg('Report deleted successfully.');
      await loadReports();
    } catch (err) {
      console.error('Failed to delete report:', err);
      setError('Unable to delete the medical report.');
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const getStatusBadge = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'low') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
          <AlertCircle className="w-3 h-3 text-amber-600" />
          Low
        </span>
      );
    }
    if (s === 'high') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
          <AlertTriangle className="w-3 h-3 text-rose-600" />
          High
        </span>
      );
    }
    if (s === 'normal') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
          <CheckCircle className="w-3 h-3 text-emerald-600" />
          Normal
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
        <Info className="w-3 h-3 text-slate-500" />
        Unknown
      </span>
    );
  };

  const getSeverityBadge = (severity) => {
    const sev = String(severity || '').toLowerCase();
    if (sev === 'high') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          Concern: High
        </span>
      );
    }
    if (sev === 'moderate') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          Concern: Moderate
        </span>
      );
    }
    if (sev === 'low') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          Concern: Low
        </span>
      );
    }
    return null;
  };

  const getOverallSeverityBadge = (severity) => {
    const sev = String(severity || '').toLowerCase();
    if (sev.includes('high')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-900 border border-rose-300 shadow-2xs">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
          Overall Severity: High Concern
        </span>
      );
    }
    if (sev.includes('moderate')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          Overall Severity: Moderate Concern
        </span>
      );
    }
    if (sev.includes('low')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
          <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
          Overall Severity: Low Concern
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
        <Info className="w-3.5 h-3.5 text-slate-500" />
        Overall Severity: Unknown
      </span>
    );
  };

  return (
    <DashboardLayout
      title="Medical Reports"
      subtitle="Upload lab documents for OCR text extraction, biomarker parsing, and AI educational guidance"
    >
      <div className="space-y-8">
        {error && (
          <Alert
            type="error"
            title="Notice"
            message={error}
            onClose={() => setError('')}
          />
        )}

        {successMsg && (
          <Alert
            type="success"
            title="Success"
            message={successMsg}
            onClose={() => setSuccessMsg('')}
          />
        )}

        {/* Global Medical Disclaimer Banner */}
        <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-4 text-xs text-amber-900 flex items-start gap-3 shadow-xs">
          <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Medical Notice:</strong> HealthSync Report Analysis provides informational guidance only and is NOT a medical diagnosis. Reference intervals can vary across laboratories. Please discuss all lab findings with your licensed healthcare professional.
          </div>
        </div>

        {/* Top Grid: Upload Section (5 cols) & Analysis Result View (7 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column (5 cols on lg) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Overall Report Assessment Card (Top of Left Column when report is selected) */}
            {selectedReport && (() => {
              const overallAssessment = selectedReport.overall_assessment || selectedReport.analysis?.overall_assessment;
              return (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4 animate-in fade-in duration-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                        Comprehensive Evaluation
                      </span>
                      <h4 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-emerald-600" />
                        Overall Report Assessment
                      </h4>
                    </div>
                    <div>
                      {getOverallSeverityBadge(overallAssessment?.overall_severity || (selectedReport.abnormal_count > 0 ? 'Moderate Concern' : 'Low Concern'))}
                    </div>
                  </div>

                  {/* Overall Findings */}
                  <div className="space-y-1 bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 text-xs">
                    <span className="font-bold text-slate-700 block uppercase tracking-wider text-[11px]">
                      Overall Findings
                    </span>
                    <p className="leading-relaxed font-semibold text-slate-800">
                      {overallAssessment?.overall_findings || (
                        selectedReport.abnormal_count > 0 
                          ? `${selectedReport.abnormal_count} parameter(s) outside expected ranges.` 
                          : 'All parameters appear within expected reference intervals.'
                      )}
                    </p>
                  </div>

                  {/* Possible Conditions / Patterns */}
                  {overallAssessment?.possible_patterns && overallAssessment.possible_patterns.length > 0 && (
                    <div className="space-y-2">
                      <span className="font-bold text-slate-700 block uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-indigo-600" />
                        Possible Conditions / Patterns
                      </span>
                      <div className="space-y-2">
                        {overallAssessment.possible_patterns.map((pat, pidx) => (
                          <div key={pidx} className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-100 text-xs space-y-1">
                            <div className="font-bold text-indigo-950 flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600"></span>
                              <span>{pat.pattern_name}</span>
                            </div>
                            <p className="text-indigo-900/90 pl-3.5 text-[11px] leading-relaxed">
                              <strong>Reason:</strong> {pat.reason}
                            </p>
                            {pat.clinical_note && (
                              <p className="text-slate-500 italic pl-3.5 text-[10px] pt-0.5">
                                {pat.clinical_note}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Overall Explanation */}
                  <div className="space-y-1 text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50/50 p-3.5 rounded-xl border border-slate-100">
                    <span className="font-bold text-slate-900 block text-xs uppercase tracking-wider mb-1">
                      Overall Explanation
                    </span>
                    <p className="leading-relaxed">
                      {overallAssessment?.overall_explanation || selectedReport.analysis?.overall_summary || selectedReport.ai_explanation || selectedReport.summary || 'Summary unavailable.'}
                    </p>
                  </div>

                  {/* Medical Safety & Reference Range Context Notes */}
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70 text-xs text-amber-900 space-y-1">
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                      <p className="leading-relaxed text-[11px]">
                        {overallAssessment?.medical_disclaimer || "This assessment is for educational purposes only and is not a medical diagnosis. Please consult a qualified healthcare professional for interpretation and diagnosis."}
                      </p>
                    </div>
                    {overallAssessment?.reference_range_note && (
                      <p className="text-[10px] text-amber-800/90 pl-6 italic">
                        ⚠️ {overallAssessment.reference_range_note}
                      </p>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Upload Area Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Upload Your Medical Report</h3>
                  <p className="text-[11px] text-slate-500">Supports PDF, PNG, JPG, JPEG (up to 10 MB)</p>
                </div>
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-md uppercase">
                  OCR Ready
                </span>
              </div>

              {/* Dropzone */}
              <div className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-6 text-center transition-colors bg-slate-50/50">
                <input
                  type="file"
                  id="report-file-input"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleFileSelect}
                  disabled={loading}
                  className="hidden"
                />
                <label htmlFor="report-file-input" className="cursor-pointer flex flex-col items-center">
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2 shadow-xs">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <p className="text-xs font-bold text-slate-800">
                    {selectedFile ? 'Change Selected File' : 'Click to Browse Report'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    PDF, PNG, JPG, or JPEG
                  </p>
                </label>
              </div>

              {/* Selected File Details */}
              {selectedFile && (
                <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100 flex items-center justify-between text-xs animate-in fade-in">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <div className="truncate">
                      <p className="font-semibold text-slate-800 truncate">{selectedFile.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {selectedFile.type || 'Document'} • {formatFileSize(selectedFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      const fileInput = document.getElementById('report-file-input');
                      if (fileInput) fileInput.value = '';
                    }}
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Analyze Report Button */}
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={loading || !selectedFile}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:bg-slate-300 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-emerald-600/20 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <LoadingSpinner size="sm" text="" />
                    <span>{loadingStep || 'Processing report...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Analyze Report</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Report Results View Column */}
          <div className="lg:col-span-7">
            {selectedReport ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6 animate-in fade-in duration-200">
                {/* Header Information */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full uppercase">
                      Analysis Complete
                    </span>
                    <h3 className="font-extrabold text-slate-900 text-base sm:text-lg mt-1">
                      {selectedReport.filename}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Uploaded on {new Date(selectedReport.created_at || selectedReport.uploaded_at).toLocaleDateString(undefined, {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedReport.abnormal_count > 0 ? (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        {selectedReport.abnormal_count} Parameter(s) Flagged
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        All Parameters Within Range
                      </span>
                    )}
                  </div>
                </div>

                {/* Parsed Test Results Table */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Identified Test Results ({selectedReport.results?.length || selectedReport.findings?.length || 0})
                    </h4>
                  </div>

                  {(selectedReport.results?.length || 0) === 0 && (selectedReport.findings?.length || 0) === 0 ? (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                      <div className="font-bold flex items-center gap-1.5 text-amber-900 text-xs sm:text-sm">
                        <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                        No structured laboratory results could be reliably extracted from this report.
                      </div>
                      <p className="text-amber-800 text-xs">
                        Review the raw extracted text using <strong>View Extracted Text</strong> below, or upload a clearer scan or document.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3">Test Name</th>
                            <th className="py-2.5 px-3">Observed Value</th>
                            <th className="py-2.5 px-3">Reference Range</th>
                            <th className="py-2.5 px-3">Source</th>
                            <th className="py-2.5 px-3 text-right">Status & Concern</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(selectedReport.results || selectedReport.findings || []).map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-2.5 px-3 font-semibold text-slate-800">
                                {item.test_name}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-900">
                                {item.value} <span className="text-slate-400 font-normal">{item.unit}</span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {item.reference_range ? `${item.reference_range} ${item.unit || ''}`.trim() : 'Not available'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                                {item.reference_range_source === 'medical_knowledge' ? (
                                  <span className="text-indigo-700 font-medium">General medical reference</span>
                                ) : item.reference_range_source === 'report' ? (
                                  <span className="text-emerald-700 font-medium">Report</span>
                                ) : (
                                  <span className="text-slate-400">Not available</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                  {getStatusBadge(item.status || item.flag)}
                                  {getSeverityBadge(item.severity)}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* AI Structured Analysis Sections */}
                <div className="space-y-6 pt-2">
                  <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                    <h3 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      <span>AI Report Analysis</span>
                    </h3>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Patient Educational Review
                    </span>
                  </div>

                  {/* Detailed Test-by-Test Explanation */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-emerald-600" />
                      Test-by-Test Explanation ({selectedReport.analysis?.test_explanations?.length || selectedReport.results?.length || 0})
                    </h4>

                    {selectedReport.analysis?.test_explanations && selectedReport.analysis.test_explanations.length > 0 ? (
                      <div className="space-y-4">
                        {selectedReport.analysis.test_explanations.map((item, idx) => {
                          const isReportSource = item.reference_range_source === 'report' && item.reference_range && !item.reference_range.toLowerCase().includes('not provided');
                          const isMedicalKnowledge = item.reference_range_source === 'medical_knowledge';
                          return (
                            <div
                              key={idx}
                              className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3.5 hover:border-emerald-200 transition-all"
                            >
                              {/* Header: Test Name, Status, Potential Concern */}
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                <div>
                                  <h5 className="font-bold text-slate-900 text-sm sm:text-base">
                                    {item.test_name}
                                  </h5>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    Observed Value: <strong className="text-slate-900 text-sm font-extrabold">{item.value} {item.unit}</strong>
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  {getStatusBadge(item.status)}
                                  {getSeverityBadge(item.severity)}
                                </div>
                              </div>

                              {/* Reference Range & Source Metadata Box */}
                              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-2">
                                {isReportSource ? (
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                                    <span>
                                      <strong>Reference Range:</strong> <span className="font-semibold text-slate-900">{item.reference_range} {item.unit}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200/60">
                                      Source: Laboratory report
                                    </span>
                                  </div>
                                ) : isMedicalKnowledge ? (
                                  <div className="space-y-2 text-slate-700">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span>
                                        <strong>Reference Range:</strong> <span className="font-semibold text-slate-900">{item.reference_range} {item.unit}</span>
                                      </span>
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-[10px] font-bold border border-indigo-200/60">
                                        Source: General medical reference
                                      </span>
                                    </div>
                                    <div className="p-2.5 rounded-lg bg-amber-50/90 border border-amber-200 text-amber-900 text-[11px] leading-relaxed flex items-start gap-2">
                                      <Info className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
                                      <span>Reference range was not provided by the laboratory. The displayed range is general medical context and may vary by laboratory and individual circumstances.</span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                                    <span>
                                      <strong>Reference Range:</strong> <span className="text-slate-400 italic">Not available</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold border border-slate-200">
                                      Source: Not available
                                    </span>
                                  </div>
                                )}
                              </div>

                              {/* What it measures */}
                              {item.what_it_measures && (
                                <div className="text-xs text-slate-600 space-y-1 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                                  <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">What this test measures:</span>
                                  <p className="leading-relaxed">{item.what_it_measures}</p>
                                </div>
                              )}

                              {/* AI Explanation / Interpretation */}
                              <div className="space-y-1 text-xs sm:text-sm text-slate-700 leading-relaxed pt-1">
                                <span className="font-bold text-slate-900 block text-xs">AI Clinical Interpretation:</span>
                                <p>{item.interpretation || item.explanation}</p>
                              </div>

                              {/* Possible Causes & Symptoms (if provided) */}
                              {((item.possible_causes && item.possible_causes.length > 0) || (item.possible_symptoms && item.possible_symptoms.length > 0)) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                  {item.possible_causes && item.possible_causes.length > 0 && (
                                    <div className="p-3 rounded-xl bg-amber-50/40 border border-amber-100 text-xs space-y-1.5">
                                      <span className="font-bold text-amber-900 block text-[11px] uppercase tracking-wider">Possible Causes:</span>
                                      <ul className="list-disc list-inside space-y-0.5 text-amber-950 text-[11px] leading-relaxed">
                                        {item.possible_causes.map((c, i) => (
                                          <li key={i}>{c}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {item.possible_symptoms && item.possible_symptoms.length > 0 && (
                                    <div className="p-3 rounded-xl bg-sky-50/40 border border-sky-100 text-xs space-y-1.5">
                                      <span className="font-bold text-sky-900 block text-[11px] uppercase tracking-wider">Associated Symptoms:</span>
                                      <ul className="list-disc list-inside space-y-0.5 text-sky-950 text-[11px] leading-relaxed">
                                        {item.possible_symptoms.map((s, i) => (
                                          <li key={i}>{s}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Condition Associations */}
                              {item.possible_condition_associations && item.possible_condition_associations.length > 0 && (
                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-600 leading-relaxed space-y-1">
                                  <span className="font-bold text-slate-700 block uppercase tracking-wider text-[10px]">Clinical Context / Conditions:</span>
                                  {item.possible_condition_associations.map((ca, i) => (
                                    <p key={i}>• {ca}</p>
                                  ))}
                                </div>
                              )}

                              {/* Guidance */}
                              {item.guidance && (
                                <div className="text-[11px] text-emerald-800 bg-emerald-50/50 p-2.5 rounded-lg border border-emerald-100 flex items-start gap-1.5">
                                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                                  <span>{item.guidance}</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                        Report values were extracted successfully, but AI interpretation is temporarily unavailable.
                      </div>
                    )}
                  </div>

                  {/* 3. Important Findings */}
                  {selectedReport.analysis?.important_findings && selectedReport.analysis.important_findings.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        Important Findings
                      </h4>
                      <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/70 space-y-2">
                        {selectedReport.analysis.important_findings.map((finding, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-amber-950">
                            <span className="text-amber-600 font-bold">•</span>
                            <span className="leading-relaxed">{finding}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 4. General Guidance */}
                  {selectedReport.analysis?.general_guidance && selectedReport.analysis.general_guidance.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        General Guidance
                      </h4>
                      <div className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-100 space-y-2">
                        {selectedReport.analysis.general_guidance.map((guide, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-700">
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{guide}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 5. Medical Attention Recommendation */}
                  {selectedReport.analysis?.medical_attention && (
                    <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-100 space-y-1.5">
                      <h4 className="text-xs font-bold text-sky-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-sky-600" />
                        Medical Attention Recommendation
                      </h4>
                      <p className="text-xs sm:text-sm text-sky-950 leading-relaxed">
                        {selectedReport.analysis.medical_attention}
                      </p>
                    </div>
                  )}
                </div>

                {/* Collapsible View Extracted Text */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowRawOCR(!showRawOCR)}
                    className="w-full py-2.5 px-4 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-between transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-400" />
                      View Extracted Text (OCR Verification)
                    </span>
                    {showRawOCR ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                  </button>

                  {showRawOCR && (
                    <div className="p-4 bg-slate-900 text-slate-100 text-xs font-mono max-h-72 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                      {selectedReport.ocr_text || selectedReport.extracted_text || 'No text extracted.'}
                    </div>
                  )}
                </div>

                {/* Medical Disclaimer Box */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {selectedReport.disclaimer || "This information is provided for general educational purposes only and is not a medical diagnosis. Please consult a qualified healthcare professional for diagnosis and treatment."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-2xl bg-white p-8 text-center text-slate-400">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                  <FileText className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-slate-700 text-sm">No Report Selected</h4>
                <p className="text-xs max-w-sm mt-1 text-slate-400 leading-relaxed">
                  Choose a PDF, PNG, JPG, or JPEG file on the left and click <strong>Analyze Report</strong>, or select a previously uploaded report below to review findings.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Previous Reports Section */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Previous Reports</h3>
              <p className="text-[11px] text-slate-400">Review your past uploaded medical documents</p>
            </div>
            <span className="text-xs text-slate-400">{reports.length} report(s)</span>
          </div>

          {historyLoading ? (
            <div className="py-8 flex justify-center">
              <LoadingSpinner size="md" text="Loading saved reports..." />
            </div>
          ) : reports.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-50" />
              <p className="font-medium">No medical reports uploaded yet.</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Your processed reports will be safely stored here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((item) => {
                const formattedDate = (item.created_at || item.uploaded_at)
                  ? new Date(item.created_at || item.uploaded_at).toLocaleDateString(undefined, {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })
                  : 'Recent';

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
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          {item.processing_status || 'Completed'}
                        </span>
                        {item.abnormal_count > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            {item.abnormal_count} Flagged
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                        {item.filename}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.results?.length || item.findings?.length || 0} parameter(s) analyzed
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => handleViewReport(item.id)}
                        className="px-3 py-1.5 bg-white border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-700 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>

                      <button
                        type="button"
                        title="Delete Report"
                        onClick={() => handleDeleteReport(item.id)}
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

export default MedicalReportPage;
