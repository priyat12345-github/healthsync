import React, { useState, useEffect } from 'react';
import { useDoctorAuth } from '../context/DoctorAuthContext';
import { doctorApi } from '../services/api';
import Alert from '../components/Alert';
import DoctorLayout from '../components/DoctorLayout';
import {
  User,
  Mail,
  Phone,
  Stethoscope,
  Clock,
  Building,
  MapPin,
  FileBadge,
  Calendar,
  Save,
  RotateCcw
} from 'lucide-react';

export default function DoctorProfilePage() {
  const { updateProfileState } = useDoctorAuth();
  const [profile, setProfile] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    specialization: '',
    qualification: '',
    experience_years: 0,
    hospital_name: '',
    location: '',
    address: '',
    license_number: '',
    consultation_fee: 0,
    available_days: '',
    available_hours: '',
    about: ''
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const data = await doctorApi.getProfile();
      setProfile(data);
      populateFormData(data);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to load doctor profile.');
    } finally {
      setLoading(false);
    }
  };

  const populateFormData = (data) => {
    setFormData({
      name: data.name || '',
      phone: data.phone || '',
      specialization: data.specialization || '',
      qualification: data.qualification || '',
      experience_years: data.experience_years || 0,
      hospital_name: data.hospital_name || '',
      location: data.location || '',
      address: data.address || '',
      license_number: data.license_number || '',
      consultation_fee: data.consultation_fee || 0,
      available_days: Array.isArray(data.available_days)
        ? data.available_days.join(', ')
        : (data.available_days || 'Monday - Saturday'),
      available_hours: data.available_hours || '09:00 AM - 05:00 PM',
      about: data.about || ''
    });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'experience_years' || name === 'consultation_fee'
        ? Number(value)
        : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const daysArray = formData.available_days
        ? formData.available_days.split(',').map(d => d.trim()).filter(Boolean)
        : [];

      const payload = {
        name: formData.name,
        phone: formData.phone,
        specialization: formData.specialization,
        qualification: formData.qualification,
        experience_years: Number(formData.experience_years),
        hospital_name: formData.hospital_name,
        location: formData.location,
        address: formData.address,
        license_number: formData.license_number,
        consultation_fee: Number(formData.consultation_fee),
        available_days: daysArray,
        available_hours: formData.available_hours,
        about: formData.about
      };

      const updated = await doctorApi.updateProfile(payload);
      setProfile(updated);
      populateFormData(updated);
      updateProfileState(updated);
      setSuccessMsg('Profile updated successfully! Changes are immediately reflected across HealthSync.');
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to update profile. Please check your inputs.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (profile) {
      populateFormData(profile);
      setSuccessMsg('');
      setErrorMsg('');
    }
  };

  if (loading) {
    return (
      <DoctorLayout title="Doctor Profile" subtitle="Managing clinical credentials">
        <div className="flex items-center justify-center py-24">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
      </DoctorLayout>
    );
  }

  return (
    <DoctorLayout
      title="Doctor Profile & Practice"
      subtitle="View and update your clinical credentials, hospital affiliations, and consultation hours."
    >
      <div className="space-y-6">
        {successMsg && (
          <Alert
            type="success"
            title="Profile Updated"
            message={successMsg}
            onClose={() => setSuccessMsg('')}
          />
        )}

        {errorMsg && (
          <Alert
            type="error"
            title="Error"
            message={errorMsg}
            onClose={() => setErrorMsg('')}
          />
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Account & Identity (Read-only section) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-4">
              <User className="w-5 h-5 text-indigo-600" />
              Account Credentials (Read-Only)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Doctor ID
                </label>
                <input
                  type="text"
                  value={profile?.id || '—'}
                  readOnly
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-500 font-mono cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    value={profile?.email || ''}
                    readOnly
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-500 cursor-not-allowed"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Account Security Role
                </label>
                <input
                  type="text"
                  value={profile?.role?.toUpperCase() || 'DOCTOR'}
                  readOnly
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-500 font-semibold cursor-not-allowed"
                />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">
              * Security identity details are managed by HealthSync administrative credentialing.
            </p>
          </div>

          {/* Professional Details */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-indigo-600" />
              Professional & Clinical Information
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Full Name (with Title) *
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="Dr. Vikram Rao"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Contact Phone Number *
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    required
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="+91 98765 43210"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Specialization / Discipline *
                </label>
                <input
                  type="text"
                  name="specialization"
                  value={formData.specialization}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="Cardiologist, Neurologist, etc."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Medical Qualification / Degrees *
                </label>
                <input
                  type="text"
                  name="qualification"
                  value={formData.qualification}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="MBBS, MD - Cardiology, DM"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Years of Clinical Experience
                </label>
                <div className="relative">
                  <Clock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="number"
                    name="experience_years"
                    min="0"
                    max="70"
                    value={formData.experience_years}
                    onChange={handleChange}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Medical Council Registration / License
                </label>
                <div className="relative">
                  <FileBadge className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    name="license_number"
                    value={formData.license_number}
                    onChange={handleChange}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="KMC-45920 / MCI-12345"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Practice Location & Affiliation */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Building className="w-5 h-5 text-indigo-600" />
              Hospital Affiliation & Practice Location
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Hospital / Clinic Name *
                </label>
                <input
                  type="text"
                  name="hospital_name"
                  value={formData.hospital_name}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="Manipal Hospital / Fortis Healthcare"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  City / Locality *
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    required
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="HAL Old Airport Road, Bengaluru"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Complete Clinic / Department Address
                </label>
                <input
                  type="text"
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="OPD Block 2, 3rd Floor, Manipal Hospital, Bengaluru 560017"
                />
              </div>
            </div>
          </div>

          {/* Timings, Fees & Bio */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-600" />
              Consultation Timings, Fees & Bio
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Consultation Fee (₹ INR)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-sm font-semibold text-slate-400">₹</span>
                  <input
                    type="number"
                    name="consultation_fee"
                    min="0"
                    step="50"
                    value={formData.consultation_fee}
                    onChange={handleChange}
                    className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Available Days (comma separated)
                </label>
                <input
                  type="text"
                  name="available_days"
                  value={formData.available_days}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="Monday, Wednesday, Friday"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  OPD Hours
                </label>
                <input
                  type="text"
                  name="available_hours"
                  value={formData.available_hours}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="10:00 AM - 04:00 PM"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  About / Professional Bio
                </label>
                <textarea
                  name="about"
                  rows="4"
                  value={formData.about}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="Brief summary of clinical expertise, specialized interventions, awards, and patient care philosophy..."
                />
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Changes
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-all shadow-indigo-200 hover:shadow-indigo-300 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Saving Profile...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save & Update Profile
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </DoctorLayout>
  );
}
