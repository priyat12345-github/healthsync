import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  Bot, 
  Activity, 
  FileText, 
  UserCheck, 
  Building2, 
  Calendar, 
  ClipboardCheck, 
  Clock, 
  FileQuestion, 
  TrendingUp,
  Info,
  CheckCircle2,
  ChevronRight,
  MessageSquare
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../components/DashboardLayout';
import DashboardCard from '../components/DashboardCard';
import Alert from '../components/Alert';
import { appointmentAPI, analyticsAPI } from '../services/api';

export const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [toast, setToast] = useState('');
  const [upcomingAppt, setUpcomingAppt] = useState(null);
  const [loadingAppt, setLoadingAppt] = useState(true);
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoadingAppt(true);
        const list = await appointmentAPI.listAppointments();
        const nextAppt = list.find(a => 
          ['ACCEPTED', 'CONFIRMED', 'PENDING'].includes(String(a.status || '').toUpperCase())
        );
        setUpcomingAppt(nextAppt || null);
      } catch (err) {
        console.error('Failed to load upcoming appointments:', err);
      } finally {
        setLoadingAppt(false);
      }

      try {
        setLoadingAnalytics(true);
        const analyticsData = await analyticsAPI.getPatientAnalytics();
        setAnalytics(analyticsData);
      } catch (err) {
        console.error('Failed to load patient analytics:', err);
      } finally {
        setLoadingAnalytics(false);
      }
    };
    fetchData();
  }, []);

  const handleCardClick = (card) => {
    if (card.isReady && card.to) {
      navigate(card.to);
    } else {
      setToast(`${card.title} is a feature planned for an upcoming development milestone. Real functionality will be connected then.`);
    }
  };

  const dashboardCards = [
    {
      title: "AI Health Assistant",
      description: "Ask general healthcare questions.",
      icon: <Bot className="w-5 h-5" />,
      badge: "Available Now",
      isReady: true,
      actionText: "Chat with AI",
      to: "/chat"
    },
    {
      title: "Symptom Analysis",
      description: "Get general information about your symptoms.",
      icon: <Activity className="w-5 h-5" />,
      badge: "Available Now",
      isReady: true,
      actionText: "Analyze Symptoms",
      to: "/symptoms"
    },
    {
      title: "Medical Reports",
      description: "Upload and understand your medical reports with OCR.",
      icon: <FileText className="w-5 h-5" />,
      badge: "Available Now",
      isReady: true,
      actionText: "Upload & Analyze",
      to: "/reports"
    },
    {
      title: "Find Doctors",
      description: "Explore doctors by specialization and location.",
      icon: <UserCheck className="w-5 h-5" />,
      badge: "Available Now",
      isReady: true,
      actionText: "Search Doctors",
      to: "/doctors-hospitals?tab=doctors"
    },
    {
      title: "Find Hospitals",
      description: "Find accredited hospitals and emergency care.",
      icon: <Building2 className="w-5 h-5" />,
      badge: "Available Now",
      isReady: true,
      actionText: "Search Facilities",
      to: "/doctors-hospitals?tab=hospitals"
    },
    {
      title: "Appointments",
      description: "Manage your doctor consultations.",
      icon: <Calendar className="w-5 h-5" />,
      badge: "Available Now",
      isReady: true,
      actionText: "View Appointments",
      to: "/appointments"
    },
    {
      title: "Surgery Care",
      description: "Pre-surgery checklist & post-op recovery monitoring.",
      icon: <ClipboardCheck className="w-5 h-5" />,
      badge: "Available Now",
      isReady: true,
      actionText: "Open Surgery Care",
      to: "/surgery-care"
    },
  ];

  return (
    <DashboardLayout
      title="HealthSync – AI That Cares"
      subtitle={`Welcome, ${user?.name || 'Patient'}`}
    >
      <div className="space-y-8">
        {toast && (
          <Alert
            type="info"
            title="Feature Notice"
            message={toast}
            onClose={() => setToast('')}
          />
        )}

        {/* Welcome Callout Banner */}
        <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-cyan-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-teal-900/10">
          <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-semibold uppercase tracking-wider">
            HealthSync • Active Patient Portal
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold mt-3">
            Welcome, {user?.name || 'Patient'}
          </h2>
          <p className="text-emerald-100 text-xs sm:text-sm max-w-2xl mt-1.5 leading-relaxed">
            Your healthcare workspace is active. You can consult the AI Health Assistant or use Symptom Analysis for educational triage. Remaining clinical modules will be connected in future milestones.
          </p>
        </div>

        {/* Reusable Dashboard Cards Grid: Desktop 4 / Tablet 2 / Mobile 1 */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Healthcare Modules
            </h3>
            <span className="text-xs text-slate-400">
              Click any card to inspect status
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {dashboardCards.map((card, idx) => (
              <DashboardCard
                key={idx}
                icon={card.icon}
                title={card.title}
                description={card.description}
                actionText={card.actionText || "Explore Module"}
                badge={card.badge || "Coming Soon"}
                isReady={card.isReady}
                onClick={() => handleCardClick(card)}
              />
            ))}
          </div>
        </div>

        {/* Real Empty States Sections (No fake clinical data) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Dynamic Upcoming Appointment Summary */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-teal-600" />
                  <h4 className="font-bold text-slate-800 text-sm">Upcoming Appointment</h4>
                </div>
                <Link to="/appointments" className="text-xs text-teal-600 font-bold hover:underline">
                  View All
                </Link>
              </div>

              {loadingAppt ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Loading appointment details...
                </div>
              ) : upcomingAppt ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-100 flex items-start justify-between gap-2">
                    <div>
                      <h5 className="text-xs font-bold text-slate-900">
                        {upcomingAppt.doctor_name || upcomingAppt.doctorName || 'Dr. Specialist'}
                      </h5>
                      <p className="text-[11px] text-teal-700 font-medium">
                        {upcomingAppt.doctor_specialization || upcomingAppt.doctorSpecialization || 'Clinical Consultation'}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      ['ACCEPTED', 'CONFIRMED'].includes(String(upcomingAppt.status || '').toUpperCase())
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {String(upcomingAppt.status || '').toUpperCase()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{upcomingAppt.date || upcomingAppt.appointmentDate}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{upcomingAppt.time || upcomingAppt.appointmentTime}</span>
                    </div>
                  </div>

                  {upcomingAppt.hospital && (
                    <p className="text-[11px] text-slate-500 truncate">
                      Facility: {upcomingAppt.hospital}
                    </p>
                  )}
                </div>
              ) : (
                <div className="py-8 text-center text-slate-400 space-y-2">
                  <Clock className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-medium text-slate-600">No upcoming appointments.</p>
                  <p className="text-[11px] text-slate-400">
                    Book a consultation with certified doctors anytime.
                  </p>
                </div>
              )}
            </div>
            
            <div className="pt-4 mt-2 border-t border-slate-50">
              <Link
                to="/doctors-hospitals"
                className="text-xs text-teal-700 font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>Find Doctors & Book</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Dynamic Medical Reports Activity */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-sky-600" />
                  <h4 className="font-bold text-slate-800 text-sm">Medical Reports</h4>
                </div>
                <Link to="/reports" className="text-xs text-sky-600 font-bold hover:underline">
                  View All
                </Link>
              </div>

              {loadingAnalytics ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Loading reports summary...
                </div>
              ) : (analytics?.totalMedicalReports || 0) > 0 ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-100 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        {analytics.totalMedicalReports} Document{analytics.totalMedicalReports > 1 ? 's' : ''} Analyzed
                      </span>
                      <span className="text-[11px] text-sky-700 font-medium">
                        AI-extracted clinical summaries
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                      OCR Ready
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Your lab investigations and prescriptions are securely indexed for clinical consultations.
                  </p>
                </div>
              ) : (
                <div className="py-8 text-center text-slate-400 space-y-2">
                  <FileQuestion className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-medium text-slate-600">No medical reports uploaded yet.</p>
                  <p className="text-[11px] text-slate-400">
                    Upload lab tests, discharge summaries, or imaging for AI analysis.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-4 mt-2 border-t border-slate-50">
              <Link
                to="/reports"
                className="text-xs text-sky-700 font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>Upload New Report</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Dynamic Health Activity & Care Summary */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-purple-600" />
                  <h4 className="font-bold text-slate-800 text-sm">Surgery & Care Activity</h4>
                </div>
                <Link to="/surgery-care" className="text-xs text-purple-600 font-bold hover:underline">
                  Details
                </Link>
              </div>

              {loadingAnalytics ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Loading care activity...
                </div>
              ) : (analytics?.activeSurgeryCareRecords || 0) > 0 ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-100 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        {analytics.activeSurgeryCareRecords} Active Care Record{analytics.activeSurgeryCareRecords > 1 ? 's' : ''}
                      </span>
                      <span className="text-[11px] text-purple-700 font-medium">
                        {analytics.preSurgeryReady ? 'Marked Ready for Surgery' : 'Pre-op / Recovery Ongoing'}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      analytics.preSurgeryReady
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {analytics.preSurgeryReady ? 'READY' : 'IN REVIEW'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl">
                    <span className="flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-purple-500" />
                      Unread Doctor Messages:
                    </span>
                    <span className="font-bold text-slate-800">
                      {analytics?.unreadMessages || 0}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-slate-400 space-y-2">
                  <Activity className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-medium text-slate-600">No active surgical care.</p>
                  <p className="text-[11px] text-slate-400">
                    Surgical checklists and recovery monitoring activate upon accepted surgery appointments.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-4 mt-2 border-t border-slate-50">
              <Link
                to="/surgery-care"
                className="text-xs text-purple-700 font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>Open Care Hub</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default DashboardPage;
