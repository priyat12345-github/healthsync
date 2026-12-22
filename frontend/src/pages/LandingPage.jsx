import React from 'react';
import { Link } from 'react-router-dom';
import { 
  Bot, 
  Activity, 
  FileText, 
  UserCheck, 
  Building2, 
  Calendar, 
  HeartHandshake, 
  ShieldCheck, 
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LandingPage = () => {
  const { isAuthenticated } = useAuth();

  const features = [
    {
      icon: <Bot className="w-6 h-6 text-emerald-600" />,
      title: "AI Healthcare Assistant",
      desc: "Conversational health guidance powered by state-of-the-art LLMs with safety-first guardrails."
    },
    {
      icon: <Activity className="w-6 h-6 text-teal-600" />,
      title: "Symptom Analysis",
      desc: "Structured triage assessing symptoms, duration, and severity to provide clear next steps."
    },
    {
      icon: <FileText className="w-6 h-6 text-sky-600" />,
      title: "Medical Report OCR",
      desc: "Instant document text extraction and educational test interpretation for lab reports."
    },
    {
      icon: <UserCheck className="w-6 h-6 text-indigo-600" />,
      title: "Doctor Recommendations",
      desc: "Discover verified specialists matched to your specific symptoms, location, and schedule."
    },
    {
      icon: <Building2 className="w-6 h-6 text-purple-600" />,
      title: "Hospital Search",
      desc: "Search healthcare facilities by medical specialty, distance, and direct physician links."
    },
    {
      icon: <Calendar className="w-6 h-6 text-rose-600" />,
      title: "Appointment Booking",
      desc: "Conflict-free slot reservation with real-time confirmation and dashboard tracking."
    },
    {
      icon: <HeartHandshake className="w-6 h-6 text-amber-600" />,
      title: "Surgery Care Companion",
      desc: "Pre-surgery checklists and post-surgery daily health logs tracking pain and vitals over time."
    },
    {
      icon: <ShieldCheck className="w-6 h-6 text-emerald-700" />,
      title: "Private & Secure",
      desc: "JWT-secured architecture, hashed credentials, and strictly patient-centered data isolation."
    }
  ];

  return (
    <div className="space-y-16 pb-20">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/70 via-white to-slate-50 pt-16 pb-24 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold mb-6 border border-emerald-200">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Unified AI Healthcare Assistance Platform</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Healthcare Connected. <br />
            <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 bg-clip-text text-transparent">
              AI That Truly Cares.
            </span>
          </h1>

          <p className="mt-6 max-w-2xl mx-auto text-lg text-slate-600 leading-relaxed">
            HealthSync bridges the gap between fragmented medical services. Ask health questions, analyze reports, find specialists, book visits, and monitor surgical recovery—all in one secure place.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-4">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-600/30 transition-all hover:scale-102"
              >
                Go to Patient Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-600/30 transition-all hover:scale-102"
                >
                  Create Patient Account
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold border border-slate-300 shadow-sm transition-all"
                >
                  Sign In to HealthSync
                </Link>
              </>
            )}
          </div>

          {/* Academic Prototype Notice */}
          <div className="mt-10 max-w-xl mx-auto p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900 leading-normal text-left sm:text-center">
            <strong>Important Medical Notice:</strong> HealthSync is an academic functional prototype. AI-generated insights are educational and informational. They do not constitute formal medical diagnosis or replace physician consultation.
          </div>
        </div>
      </section>

      {/* Core Services Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            All-In-One Healthcare Ecosystem
          </h2>
          <p className="text-slate-600 mt-2 text-sm sm:text-base">
            Eliminate scattered apps. HealthSync consolidates every touchpoint of your care journey.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((item, idx) => (
            <div
              key={idx}
              className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow group flex flex-col justify-between"
            >
              <div>
                <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  {item.icon}
                </div>
                <h3 className="font-semibold text-slate-900 text-base mb-2">
                  {item.title}
                </h3>
                <p className="text-slate-600 text-sm leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default LandingPage;
