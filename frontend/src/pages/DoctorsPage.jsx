import React, { useState, useEffect } from 'react';
import { 
  UserCheck, 
  Search, 
  MapPin, 
  Clock, 
  Calendar, 
  Star, 
  DollarSign, 
  CheckCircle2,
  Stethoscope
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { doctorAPI, hospitalAPI, appointmentAPI } from '../services/api';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';
import Modal from '../components/Modal';

export const DoctorsPage = () => {
  const [doctors, setDoctors] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [consultationType, setConsultationType] = useState('All');

  // Booking Modal
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [bookingDate, setBookingDate] = useState('2026-10-15');
  const [bookingTime, setBookingTime] = useState('10:00 AM');
  const [bookingReason, setBookingReason] = useState('Comprehensive clinical evaluation');
  const [selectedHospitalId, setSelectedHospitalId] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const specialties = [
    'All Specialties',
    'General Physician',
    'Cardiologist',
    'Dermatologist',
    'Neurologist',
    'Orthopedic',
    'Pediatrician',
  ];

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    fetchDoctors();
  }, [specialization, consultationType]);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const [docs, hosps] = await Promise.all([
        doctorAPI.getDoctors(),
        hospitalAPI.getHospitals()
      ]);
      setDoctors(docs);
      setHospitals(hosps);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch doctor catalog.');
    } finally {
      setLoading(false);
    }
  };

  const fetchDoctors = async () => {
    try {
      const params = {};
      if (specialization && specialization !== 'All Specialties') params.specialization = specialization;
      if (consultationType && consultationType !== 'All') params.consultation_type = consultationType;
      if (search.trim()) params.search = search.trim();
      const res = await doctorAPI.getDoctors(params);
      setDoctors(res);
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenBooking = (doc) => {
    setSelectedDoctor(doc);
    // Find matching hospital or default to first
    const matchedHosp = hospitals.find(h => h.name.toLowerCase() === doc.hospital.toLowerCase());
    setSelectedHospitalId(matchedHosp ? matchedHosp.id : hospitals[0]?.id || '');
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!selectedDoctor || !selectedHospitalId) return;

    try {
      setSubmittingBooking(true);
      setError('');
      await appointmentAPI.bookAppointment({
        doctor_id: selectedDoctor.id,
        hospital_id: selectedHospitalId,
        date: bookingDate,
        time: bookingTime,
        reason: bookingReason
      });
      setSuccess(`Appointment booked successfully with ${selectedDoctor.name} for ${bookingDate} at ${bookingTime}.`);
      setSelectedDoctor(null);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to book appointment slot. It may already be reserved.');
    } finally {
      setSubmittingBooking(false);
    }
  };

  return (
    <DashboardLayout
      title="Find & Recommend Doctors"
      subtitle="Discover certified healthcare specialists matched by specialty, location, and consultation mode"
    >
      <div className="space-y-6">
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchDoctors()}
              placeholder="Search by physician name, specialty, or clinic..."
              className="w-full pl-10 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
            >
              {specialties.map((s, i) => (
                <option key={i} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={consultationType}
              onChange={(e) => setConsultationType(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
            >
              <option value="All">All Modes</option>
              <option value="Virtual">Virtual Telehealth</option>
              <option value="In-person">In-Person Visit</option>
            </select>
          </div>
        </div>

        {/* Doctors Grid */}
        {loading ? (
          <div className="py-12 flex justify-center">
            <LoadingSpinner size="lg" text="Searching available physicians..." />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {doctors.map((doc) => (
              <div
                key={doc.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-base border border-emerald-100">
                      <Stethoscope className="w-6 h-6" />
                    </div>
                    <div className="flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{doc.rating}</span>
                    </div>
                  </div>

                  <h3 className="font-extrabold text-slate-900 text-sm">{doc.name}</h3>
                  <span className="text-xs font-bold text-emerald-700">{doc.specialization}</span>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{doc.hospital} ({doc.location})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{doc.available_time}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span className="truncate">{doc.available_days?.join(', ')}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Fee</span>
                    <span className="text-sm font-bold text-slate-800">${doc.consultation_fee}</span>
                  </div>

                  <button
                    onClick={() => handleOpenBooking(doc)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                  >
                    Book Visit
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal: Book Appointment */}
        <Modal
          isOpen={!!selectedDoctor}
          onClose={() => setSelectedDoctor(null)}
          title={`Book Appointment • ${selectedDoctor?.name}`}
        >
          <form onSubmit={handleConfirmBooking} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hospital / Facility
              </label>
              <select
                value={selectedHospitalId}
                onChange={(e) => setSelectedHospitalId(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
              >
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>{h.name} - {h.location}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Time Slot
                </label>
                <select
                  value={bookingTime}
                  onChange={(e) => setBookingTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="09:00 AM">09:00 AM</option>
                  <option value="10:00 AM">10:00 AM</option>
                  <option value="11:30 AM">11:30 AM</option>
                  <option value="02:00 PM">02:00 PM</option>
                  <option value="03:30 PM">03:30 PM</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Visit
              </label>
              <textarea
                rows={2}
                required
                value={bookingReason}
                onChange={(e) => setBookingReason(e.target.value)}
                placeholder="Describe your primary reason for consulting this doctor..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedDoctor(null)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingBooking}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-semibold"
              >
                {submittingBooking ? 'Confirming...' : 'Confirm Reservation'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default DoctorsPage;
