# HealthSync – AI That Cares
### Complete AI-Powered Unified Healthcare Assistance Platform

> **Academic & Functional Prototype Notice**  
> HealthSync is an academic, functional prototype designed to demonstrate unified healthcare coordination. The platform provides educational and informational assistance only. It does **not** provide definitive medical diagnoses, prescribe medications, or replace consultations with licensed physicians or emergency medical services.

---

## 1. Project Overview & Problem Statement

Modern healthcare services are largely siloed: patients consult one app for symptom analysis, another website to find clinics, store paper documents for laboratory reports, and receive verbal instructions for surgeries. **HealthSync** consolidates these critical workflows into a single, cohesive, patient-centered platform with medical safety guardrails.

### Implemented Platform Features:
1. **AI Healthcare Chatbot**: Empathetic conversational triage with red-flag emergency screening, session history, and disclaimer notices.
2. **Symptom Analysis**: Structured evaluation of reported symptoms, duration, and patient context, categorizing severity (Low / Moderate / High) and recommending next steps.
3. **Medical Report OCR Analyzer**: Upload PDF or image lab reports (or one-click sample reports), extract text, parse vital biomarkers (Hemoglobin, WBC, Platelets, Glucose, Creatinine, Cholesterol) with reference ranges and abnormal flags, and view raw OCR text.
4. **Doctor Recommendation**: Search verified physicians by specialty, location, consultation mode (In-person / Virtual), rating, and fee.
5. **Hospital & Facility Search**: Locate accredited healthcare centers filtered by clinical department, location, distance, and 24/7 emergency capabilities.
6. **Appointment Booking**: Conflict-free slot reservation preventing double bookings, with instant status confirmation, rescheduling, and cancellation.
7. **Pre-Surgery Care**: Procedure tracking, doctor-provided preparation instructions, and interactive preparation checklists with persistent progress bars.
8. **Post-Surgery Monitoring**: Daily health logging of pain scores (0–10), body temperature, observed symptoms, medication adherence, and clinical recovery alerts.
9. **Patient Health Dashboard**: Consolidated overview with summary statistics, upcoming visits, lab summaries, and interactive SVG recovery trend charts.
10. **Secure Authentication & Profile**: Salted Bcrypt password hashing, stateless HS256 JWT tokens, protected routes, and profile management.

---

## 2. System Architecture

```
┌────────────────────────────────────────────────────────┐
│                   React + Vite Client                  │
│       Tailwind CSS • React Router • Lucide Icons       │
│  ├── Navbar & Medical Disclaimer Banners               │
│  ├── AuthContext (JWT persistence in localStorage)     │
│  ├── Axios Interceptor (Auto-attaches Bearer JWT)      │
│  └── 10 Dedicated Healthcare Module Pages              │
└───────────────────────────┬────────────────────────────┘
                            │ REST API (Bearer JWT)
                            ▼
┌────────────────────────────────────────────────────────┐
│                   FastAPI Backend Core                 │
│  ├── Security (Bcrypt salted hashing & HS256 JWT)      │
│  ├── AI Layer (Gemini / OpenAI / Groq / Fallback KB)   │
│  ├── OCR Engine (PyPDF text parsing & lab extraction)  │
│  ├── Database Manager (Motor Driver + In-Memory Store) │
│  └── 9 Modular Route Controllers & Services            │
└───────────────────────────┬────────────────────────────┘
                            │ Motor / PyMongo
                            ▼
┌────────────────────────────────────────────────────────┐
│             MongoDB Atlas (healthsync_db)              │
│ Collections: users, doctors, hospitals, appointments,  │
│ reports, chat_sessions, messages, symptoms, surgeries  │
└────────────────────────────────────────────────────────┘
```

---

## 3. Directory Structure

```
healthsync/
│
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py               # FastAPI entrypoint, lifespan, CORS & routers
│   │   ├── config.py             # Pydantic Settings & environment variables
│   │   ├── database.py           # Motor async client, sample seed data & mock store
│   │   ├── ai/
│   │   │   ├── __init__.py
│   │   │   └── llm_service.py    # LLM service with emergency screening & fallback
│   │   ├── ocr/
│   │   │   ├── __init__.py
│   │   │   └── ocr_service.py    # PDF & document parser with biomarker regex
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   └── user.py           # Document serializing helpers
│   │   ├── schemas/              # Pydantic v2 validation models
│   │   │   ├── auth.py
│   │   │   ├── chat.py
│   │   │   ├── symptom.py
│   │   │   ├── report.py
│   │   │   ├── doctor.py
│   │   │   ├── hospital.py
│   │   │   ├── appointment.py
│   │   │   ├── surgery.py
│   │   │   └── dashboard.py
│   │   ├── services/             # Business logic layer
│   │   │   ├── auth_service.py
│   │   │   ├── chat_service.py
│   │   │   ├── symptom_service.py
│   │   │   ├── report_service.py
│   │   │   ├── doctor_service.py
│   │   │   ├── hospital_service.py
│   │   │   ├── appointment_service.py
│   │   │   ├── surgery_service.py
│   │   │   └── dashboard_service.py
│   │   ├── routes/               # API route endpoints
│   │   │   ├── auth.py
│   │   │   ├── chat.py
│   │   │   ├── symptoms.py
│   │   │   ├── reports.py
│   │   │   ├── doctors.py
│   │   │   ├── hospitals.py
│   │   │   ├── appointments.py
│   │   │   ├── surgery.py
│   │   │   └── dashboard.py
│   │   └── utils/
│   │       ├── __init__.py
│   │       └── security.py       # Bcrypt & JWT cryptography
│   ├── tests/
│   │   ├── __init__.py
│   │   ├── test_auth.py          # Authentication tests
│   │   └── test_full_suite.py    # End-to-end integration test suite
│   ├── requirements.txt
│   ├── .env.example
│   └── .env
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Alert.jsx         # Accessible notification alerts
│   │   │   ├── DashboardLayout.jsx # Page wrapper with responsive sidebar
│   │   │   ├── HealthChart.jsx   # SVG recovery & pain progression chart
│   │   │   ├── LoadingSpinner.jsx
│   │   │   ├── Modal.jsx         # Modal dialog
│   │   │   ├── Navbar.jsx        # Navigation & medical disclaimer header
│   │   │   └── Sidebar.jsx       # 10-module care navigation sidebar
│   │   ├── context/
│   │   │   └── AuthContext.jsx   # Global auth state & token synchronization
│   │   ├── pages/
│   │   │   ├── AppointmentsPage.jsx    # Appointment booking & rescheduling
│   │   │   ├── ChatbotPage.jsx         # AI Healthcare assistant chat
│   │   │   ├── DashboardPage.jsx       # Main patient health overview
│   │   │   ├── DoctorsPage.jsx         # Doctor search & booking
│   │   │   ├── HospitalsPage.jsx       # Hospital search directory
│   │   │   ├── LandingPage.jsx         # Public presentation hero
│   │   │   ├── LoginPage.jsx           # Sign-in page + demo prefill
│   │   │   ├── MedicalReportPage.jsx   # OCR lab test analyzer
│   │   │   ├── PostSurgeryPage.jsx     # Post-op vitals & pain tracking
│   │   │   ├── PreSurgeryPage.jsx      # Surgery preparation checklist
│   │   │   ├── ProfilePage.jsx         # Profile management
│   │   │   └── SignupPage.jsx          # Patient registration
│   │   ├── services/
│   │   │   └── api.js            # Axios client with JWT interceptor
│   │   ├── App.jsx               # ProtectedRoute configuration
│   │   ├── index.css             # Tailwind base & utilities
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
│
├── .gitignore
└── README.md
```

---

## 4. How to Run the Application

### 4.1 Start the FastAPI Backend
```powershell
cd C:\Users\priya\.gemini\antigravity\scratch\healthsync
$env:PYTHONPATH = "backend"
.\.venv\Scripts\python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- API Docs: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/health`

### 4.2 Start the React Frontend
```powershell
cd C:\Users\priya\.gemini\antigravity\scratch\healthsync\frontend
npm run dev
```
- Web Application: `http://localhost:5173`

---

## 5. Automated Testing

Run the full integration test suite covering auth, AI chatbot, symptom triage, doctor/hospital catalogs, appointment booking conflicts, OCR report parsing, and surgery tracking:
```powershell
cd C:\Users\priya\.gemini\antigravity\scratch\healthsync
$env:PYTHONPATH = "backend"
.\.venv\Scripts\python -m pytest backend/tests/ -v
```
All 6 test suites execute with 100% pass rate.

## 6. Live Demo links

Patient Portal: https://healthsync-patient.vercel.app
Doctor Portal: https://healthsync-doctor.vercel.app/login
Backend API Docs: https://healthsync-backend-ipkh.onrender.com/docs
