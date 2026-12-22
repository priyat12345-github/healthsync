import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getLocalDateStr, validateFutureDate } from '../utils/dateValidation';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Search,
  MapPin,
  Crosshair,
  UserCheck,
  Building2,
  Star,
  Clock,
  Phone,
  Calendar,
  AlertCircle,
  X,
  Map as MapIcon,
  Shield,
  Stethoscope,
  ExternalLink,
  ChevronRight,
  Filter,
  RefreshCw,
  Sparkles,
  Info,
  Navigation,
  Compass
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import Alert from '../components/Alert';
import { appointmentAPI, doctorAPI, hospitalAPI } from '../services/api';

// Pre-mapped localities for sub-city precision (measuring from neighborhoods rather than city center)
const LOCALITIES_BY_CITY = {
  Bengaluru: [
    { name: 'Koramangala', lat: 12.9352, lng: 77.6245 },
    { name: 'Indiranagar', lat: 12.9784, lng: 77.6408 },
    { name: 'Whitefield', lat: 12.9698, lng: 77.7499 },
    { name: 'Jayanagar', lat: 12.9308, lng: 77.5838 },
    { name: 'Malleshwaram', lat: 13.0031, lng: 77.5643 },
    { name: 'Electronic City', lat: 12.8452, lng: 77.6602 },
    { name: 'HSR Layout', lat: 12.9121, lng: 77.6446 },
    { name: 'Hebbal', lat: 13.0358, lng: 77.5970 },
    { name: 'Bannerghatta Road', lat: 12.8943, lng: 77.5985 },
    { name: 'HAL Old Airport Road', lat: 12.9582, lng: 77.6485 },
    { name: 'Cunningham Road', lat: 12.9880, lng: 77.5970 },
    { name: 'Bommasandra / Anekal', lat: 12.8123, lng: 77.6946 }
  ],
  Shivamogga: [
    { name: 'Durgigudi', lat: 13.9340, lng: 75.5710 },
    { name: 'Tilak Nagar', lat: 13.9280, lng: 75.5640 },
    { name: 'Harakere / NT Road', lat: 13.9168, lng: 75.5925 },
    { name: 'Kuvempu Road', lat: 13.9355, lng: 75.5788 },
    { name: 'Sagar Road / Jail Circle', lat: 13.9318, lng: 75.5672 },
    { name: 'Vinoba Nagara', lat: 13.9450, lng: 75.5580 },
    { name: 'Gandhi Nagara', lat: 13.9390, lng: 75.5750 }
  ],
  Mysuru: [
    { name: 'Kuvempunagar', lat: 12.2922, lng: 76.6273 },
    { name: 'Jayalakshmipuram', lat: 12.3160, lng: 76.6290 },
    { name: 'Gokulam', lat: 12.3280, lng: 76.6340 },
    { name: 'Saraswathipuram', lat: 12.3060, lng: 76.6360 },
    { name: 'Agrahara / MG Road', lat: 12.2974, lng: 76.6558 },
    { name: 'Bannimantap / Ring Road', lat: 12.3550, lng: 76.6450 },
    { name: 'Siddhartha Layout', lat: 12.3020, lng: 76.6850 }
  ]
};

// Client-side Haversine Distance Calculator (km)
const calculateHaversineKm = (lat1, lon1, lat2, lon2) => {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371.0;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

// Custom Map Markers to eliminate broken Vite asset paths
const createMarkerIcon = (emoji, bgColor) => {
  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `
      <div style="
        background-color: ${bgColor};
        color: white;
        border-radius: 50%;
        width: 36px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 10px rgba(0,0,0,0.3);
        border: 2px solid white;
        font-size: 16px;
        transition: transform 0.2s ease;
      ">
        ${emoji}
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -36]
  });
};

const doctorMarkerIcon = createMarkerIcon('🩺', '#059669'); // emerald
const hospitalMarkerIcon = createMarkerIcon('🏥', '#2563eb'); // blue
const userMarkerIcon = createMarkerIcon('📍', '#dc2626'); // red

export const DoctorHospitalDiscoveryPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  // Tab State: 'doctors' | 'hospitals'
  const initialTab = searchParams.get('tab') === 'hospitals' ? 'hospitals' : 'doctors';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Filters State
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [selectedLocation, setSelectedLocation] = useState(searchParams.get('location') || '');
  const [selectedLocality, setSelectedLocality] = useState('');
  const [selectedSpecialization, setSelectedSpecialization] = useState(searchParams.get('specialization') || '');
  const [selectedSpecialty, setSelectedSpecialty] = useState(searchParams.get('specialty') || '');
  const [consultationType, setConsultationType] = useState('All');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [radiusKm, setRadiusKm] = useState('All');

  // Geolocation & Custom Live Origin State
  const [userCoords, setUserCoords] = useState(null);
  const [originLabel, setOriginLabel] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locationStatus, setLocationStatus] = useState('');

  // Map View Toggle
  const [showMap, setShowMap] = useState(true);

  // Data State
  const [doctors, setDoctors] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [specializationsList, setSpecializationsList] = useState([]);
  const [hospitalSpecialtiesList, setHospitalSpecialtiesList] = useState([]);
  const [locationsList, setLocationsList] = useState(['Bengaluru', 'Shivamogga', 'Mysuru']);

  // Loading & Error States
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Detail Modal States
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [selectedHospital, setSelectedHospital] = useState(null);

  // Appointment Request States
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [bookingDoctor, setBookingDoctor] = useState(null);
  const [bookingDate, setBookingDate] = useState(() => {
    const tmrw = new Date();
    tmrw.setDate(tmrw.getDate() + 1);
    return tmrw.toISOString().split('T')[0];
  });
  const [bookingTime, setBookingTime] = useState('10:00 AM');
  const [bookingReason, setBookingReason] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState('');
  const [bookingError, setBookingError] = useState('');

  const handleOpenBooking = (doc) => {
    setBookingDoctor(doc);
    setBookingReason('');
    setBookingSuccess('');
    setBookingError('');
    setIsBookingModalOpen(true);
  };

  const handleSendAppointmentRequest = async (e) => {
    e.preventDefault();
    if (!bookingDoctor) return;
    const dateErr = validateFutureDate(bookingDate, 'appointment', 365, bookingTime);
    if (dateErr) {
      setBookingError(dateErr);
      return;
    }
    if (!bookingReason.trim()) {
      setBookingError('Please enter a brief clinical reason for the visit.');
      return;
    }
    setBookingSubmitting(true);
    setBookingError('');
    setBookingSuccess('');
    try {
      await appointmentAPI.requestAppointment({
        doctorId: bookingDoctor.id,
        appointmentDate: bookingDate,
        appointmentTime: bookingTime,
        reason: bookingReason.trim(),
        hospitalId: bookingDoctor.hospital_id
      });
      setBookingSuccess(`Appointment request sent to ${bookingDoctor.name}! Current status: PENDING. Waiting for doctor confirmation.`);
    } catch (err) {
      setBookingError(err.response?.data?.detail || 'Unable to submit appointment request. Please choose an alternative slot or try again.');
    } finally {
      setBookingSubmitting(false);
    }
  };

  // Leaflet Map Ref
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const userMarkerRef = useRef(null);

  // Try reading GPS location once on page mount automatically (if permitted)
  useEffect(() => {
    if (navigator.geolocation && !userCoords) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setUserCoords(coords);
          setOriginLabel('Your Live GPS Position');
          setLocationStatus(`Live GPS detected (${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)})`);
        },
        () => {
          // Silent fallback if permission prompt is ignored or denied
        },
        { timeout: 6000, enableHighAccuracy: true }
      );
    }
  }, []);

  // Load initial dropdown options
  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const [specs, hospSpecs, docLocs] = await Promise.all([
          doctorAPI.getSpecializations().catch(() => []),
          hospitalAPI.getSpecialties().catch(() => []),
          doctorAPI.getLocations().catch(() => [])
        ]);

        if (specs && specs.length) setSpecializationsList(specs);
        if (hospSpecs && hospSpecs.length) setHospitalSpecialtiesList(hospSpecs);
        if (docLocs && docLocs.length) {
          const merged = Array.from(new Set([...docLocs, 'Bengaluru', 'Shivamogga', 'Mysuru']));
          setLocationsList(merged);
        }
      } catch (e) {
        console.warn('Metadata fetch notice:', e);
      }
    };
    fetchMetadata();
  }, []);

  // Sync tab with URL
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    const newParams = new URLSearchParams(searchParams);
    newParams.set('tab', tab);
    setSearchParams(newParams);
  };

  // Main Data Fetching
  const fetchProviders = async () => {
    setLoading(true);
    setError('');
    try {
      const radiusParam = radiusKm !== 'All' ? parseFloat(radiusKm) : undefined;
      const latParam = userCoords ? userCoords.latitude : undefined;
      const lngParam = userCoords ? userCoords.longitude : undefined;

      if (activeTab === 'doctors') {
        const params = {
          search: searchQuery.trim() || undefined,
          location: selectedLocation && selectedLocation !== 'All' ? selectedLocation : undefined,
          specialization: selectedSpecialization && selectedSpecialization !== 'All' ? selectedSpecialization : undefined,
          consultation_type: consultationType !== 'All' ? consultationType : undefined,
          lat: latParam,
          lng: lngParam,
          radius_km: radiusParam
        };
        const data = await doctorAPI.getDoctors(params);
        setDoctors(data);
      } else {
        const params = {
          search: searchQuery.trim() || undefined,
          location: selectedLocation && selectedLocation !== 'All' ? selectedLocation : undefined,
          specialty: selectedSpecialty && selectedSpecialty !== 'All' ? selectedSpecialty : undefined,
          lat: latParam,
          lng: lngParam,
          radius_km: radiusParam
        };
        let data = await hospitalAPI.getHospitals(params);
        if (emergencyOnly) {
          data = data.filter((h) => h.emergency_services);
        }
        setHospitals(data);
      }
    } catch (err) {
      console.error('Error fetching providers:', err);
      setError('Unable to load healthcare providers. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Trigger fetch when filters or user coordinates change
  useEffect(() => {
    fetchProviders();
  }, [
    activeTab,
    selectedLocation,
    selectedSpecialization,
    selectedSpecialty,
    consultationType,
    emergencyOnly,
    radiusKm,
    userCoords
  ]);

  // Handle manual search submit
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchProviders();
  };

  // Clear all filters
  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedLocation('');
    setSelectedLocality('');
    setSelectedSpecialization('');
    setSelectedSpecialty('');
    setConsultationType('All');
    setEmergencyOnly(false);
    setRadiusKm('All');
    setUserCoords(null);
    setOriginLabel('');
    setLocationStatus('');
  };

  // Geolocation Handler: 1-Click Live GPS
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocating(true);
    setLocationStatus('Acquiring your exact live GPS location...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setUserCoords({ latitude, longitude });
        setOriginLabel('Your Exact Device Location');
        setSelectedLocality('');
        setIsLocating(false);
        setLocationStatus(`Live GPS active (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`);
      },
      (error) => {
        setIsLocating(false);
        let msg = 'Unable to retrieve your live GPS.';
        if (error.code === error.PERMISSION_DENIED) {
          msg = 'GPS permission denied. You can select your neighborhood or click anywhere on the map to set a live origin.';
        } else if (error.code === error.TIMEOUT) {
          msg = 'GPS timed out. Pick your neighborhood below or click the map.';
        }
        setLocationStatus(msg);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Locality / Neighborhood selection handler
  const handleLocalityChange = (e) => {
    const locName = e.target.value;
    setSelectedLocality(locName);
    if (!locName) return;

    // Find in current selectedLocation or all
    let found = null;
    if (selectedLocation && LOCALITIES_BY_CITY[selectedLocation]) {
      found = LOCALITIES_BY_CITY[selectedLocation].find((l) => l.name === locName);
    } else {
      for (const city of Object.keys(LOCALITIES_BY_CITY)) {
        found = LOCALITIES_BY_CITY[city].find((l) => l.name === locName);
        if (found) {
          setSelectedLocation(city);
          break;
        }
      }
    }

    if (found) {
      const coords = { latitude: found.lat, longitude: found.lng };
      setUserCoords(coords);
      setOriginLabel(`${found.name}`);
      setLocationStatus(`Live origin set to ${found.name} (${found.lat.toFixed(3)}, ${found.lng.toFixed(3)})`);

      // Center map on locality
      if (mapInstanceRef.current) {
        mapInstanceRef.current.setView([found.lat, found.lng], 13);
      }
    }
  };

  // Clear Geolocation / Origin
  const handleClearLocation = () => {
    setUserCoords(null);
    setOriginLabel('');
    setSelectedLocality('');
    setLocationStatus('');
  };

  // Compute live real-time distances dynamically for display & sorting
  const processedDoctors = useMemo(() => {
    return doctors.map((doc) => {
      let liveDist = doc.distance_km;
      if (userCoords && doc.latitude && doc.longitude) {
        liveDist = calculateHaversineKm(
          userCoords.latitude,
          userCoords.longitude,
          doc.latitude,
          doc.longitude
        );
      }
      return { ...doc, liveDistanceKm: liveDist };
    }).sort((a, b) => {
      if (userCoords) {
        if (a.liveDistanceKm != null && b.liveDistanceKm != null) {
          return a.liveDistanceKm - b.liveDistanceKm;
        }
      }
      return b.rating - a.rating;
    });
  }, [doctors, userCoords]);

  const processedHospitals = useMemo(() => {
    return hospitals.map((hosp) => {
      let liveDist = hosp.distance_km;
      if (userCoords && hosp.latitude && hosp.longitude) {
        liveDist = calculateHaversineKm(
          userCoords.latitude,
          userCoords.longitude,
          hosp.latitude,
          hosp.longitude
        );
      }
      return { ...hosp, liveDistanceKm: liveDist };
    }).sort((a, b) => {
      if (userCoords) {
        if (a.liveDistanceKm != null && b.liveDistanceKm != null) {
          return a.liveDistanceKm - b.liveDistanceKm;
        }
      }
      return b.rating - a.rating;
    });
  }, [hospitals, userCoords]);

  // Map Initialization, Click Listener, and Marker Updates
  useEffect(() => {
    if (!showMap) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    if (!mapContainerRef.current) return;

    const defaultCenter = userCoords
      ? [userCoords.latitude, userCoords.longitude]
      : [12.9716, 77.5946];
    const defaultZoom = userCoords ? 13 : 11;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: defaultCenter,
        zoom: defaultZoom,
        scrollWheelZoom: false
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
      }).addTo(map);

      // CLICK ANYWHERE ON MAP TO SET LIVE MEASUREMENT PIN
      map.on('click', (e) => {
        const { lat, lng } = e.latlng;
        setUserCoords({ latitude: lat, longitude: lng });
        setOriginLabel(`Custom Map Location (${lat.toFixed(3)}, ${lng.toFixed(3)})`);
        setSelectedLocality('');
        setLocationStatus(`Measuring live distance from selected map pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      });

      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    markersLayer.clearLayers();

    const bounds = [];

    // Add draggable user origin marker if available
    if (userCoords) {
      const userMarker = L.marker([userCoords.latitude, userCoords.longitude], {
        icon: userMarkerIcon,
        draggable: true,
        zIndexOffset: 1000
      }).bindPopup(`
        <div style="font-family: inherit; font-size: 13px; line-height: 1.4; min-width: 170px;">
          <strong style="color: #dc2626;">📍 Live Reference Point</strong>
          <p style="margin: 4px 0 2px; color: #1e293b; font-weight: 600; font-size: 12px;">
            ${originLabel || 'Custom Pin'}
          </p>
          <p style="margin: 0; color: #64748b; font-size: 11px;">
            Lat: ${userCoords.latitude.toFixed(4)}, Lng: ${userCoords.longitude.toFixed(4)}
          </p>
          <p style="margin: 6px 0 0; color: #059669; font-size: 10px; font-weight: 600; border-top: 1px solid #f1f5f9; padding-top: 4px;">
            ✨ Drag pin or click map to change origin
          </p>
        </div>
      `);

      userMarker.on('dragend', (event) => {
        const marker = event.target;
        const position = marker.getLatLng();
        setUserCoords({ latitude: position.lat, longitude: position.lng });
        setOriginLabel(`Dragged Pin (${position.lat.toFixed(3)}, ${position.lng.toFixed(3)})`);
        setSelectedLocality('');
        setLocationStatus(`Live distance updated from dragged pin (${position.lat.toFixed(4)}, ${position.lng.toFixed(4)})`);
      });

      markersLayer.addLayer(userMarker);
      userMarkerRef.current = userMarker;
      bounds.push([userCoords.latitude, userCoords.longitude]);
    }

    // Add Doctor or Hospital markers
    if (activeTab === 'doctors') {
      processedDoctors.forEach((doc) => {
        if (doc.latitude && doc.longitude) {
          const marker = L.marker([doc.latitude, doc.longitude], {
            icon: doctorMarkerIcon
          });

          const distDisplay = doc.liveDistanceKm != null
            ? `<p style="margin: 4px 0; color: #059669; font-weight: 700; font-size: 11px;">📍 <strong>${doc.liveDistanceKm} km live distance</strong></p>`
            : '';

          const popupContent = document.createElement('div');
          popupContent.style.fontFamily = 'inherit';
          popupContent.style.fontSize = '13px';
          popupContent.style.lineHeight = '1.4';
          popupContent.innerHTML = `
            <div style="min-width: 185px;">
              <span style="display:inline-block; font-size: 10px; font-weight: 700; background: #ecfdf5; color: #047857; padding: 2px 6px; border-radius: 4px; margin-bottom: 4px;">
                ${doc.specialization}
              </span>
              <h4 style="margin: 0 0 2px; font-weight: 700; color: #1e293b; font-size: 14px;">${doc.name}</h4>
              <p style="margin: 0; color: #64748b; font-size: 12px;">${doc.hospital}</p>
              ${distDisplay}
              <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; padding-top: 6px; border-top: 1px solid #f1f5f9;">
                <span style="font-weight: 700; color: #059669; font-size: 12px;">₹${doc.consultation_fee}</span>
                <button id="view-doc-${doc.id}" style="background: #059669; color: white; border: none; padding: 4px 8px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;">
                  View Profile
                </button>
              </div>
            </div>
          `;

          marker.bindPopup(popupContent);
          marker.on('popupopen', () => {
            const btn = document.getElementById(`view-doc-${doc.id}`);
            if (btn) {
              btn.onclick = () => setSelectedDoctor(doc);
            }
          });

          markersLayer.addLayer(marker);
          bounds.push([doc.latitude, doc.longitude]);
        }
      });
    } else {
      processedHospitals.forEach((hosp) => {
        if (hosp.latitude && hosp.longitude) {
          const marker = L.marker([hosp.latitude, hosp.longitude], {
            icon: hospitalMarkerIcon
          });

          const distDisplay = hosp.liveDistanceKm != null
            ? `<p style="margin: 4px 0; color: #2563eb; font-weight: 700; font-size: 11px;">📍 <strong>${hosp.liveDistanceKm} km live distance</strong></p>`
            : '';

          const popupContent = document.createElement('div');
          popupContent.style.fontFamily = 'inherit';
          popupContent.style.fontSize = '13px';
          popupContent.style.lineHeight = '1.4';
          popupContent.innerHTML = `
            <div style="min-width: 190px;">
              <span style="display:inline-block; font-size: 10px; font-weight: 700; background: ${hosp.emergency_services ? '#fee2e2' : '#eff6ff'}; color: ${hosp.emergency_services ? '#b91c1c' : '#1d4ed8'}; padding: 2px 6px; border-radius: 4px; margin-bottom: 4px;">
                ${hosp.emergency_services ? '🚨 24/7 Emergency Care' : '🏥 Hospital'}
              </span>
              <h4 style="margin: 0 0 2px; font-weight: 700; color: #1e293b; font-size: 14px;">${hosp.name}</h4>
              <p style="margin: 0; color: #64748b; font-size: 12px;">${hosp.location}</p>
              ${distDisplay}
              <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; padding-top: 6px; border-top: 1px solid #f1f5f9;">
                <span style="font-weight: 600; color: #eab308; font-size: 12px;">⭐ ${hosp.rating}</span>
                <button id="view-hosp-${hosp.id}" style="background: #2563eb; color: white; border: none; padding: 4px 8px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;">
                  View Details
                </button>
              </div>
            </div>
          `;

          marker.bindPopup(popupContent);
          marker.on('popupopen', () => {
            const btn = document.getElementById(`view-hosp-${hosp.id}`);
            if (btn) {
              btn.onclick = () => setSelectedHospital(hosp);
            }
          });

          markersLayer.addLayer(marker);
          bounds.push([hosp.latitude, hosp.longitude]);
        }
      });
    }

    if (bounds.length > 0 && !userCoords) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
    }
  }, [showMap, activeTab, processedDoctors, processedHospitals, userCoords, originLabel]);

  // Available localities for current selection
  const availableLocalities = useMemo(() => {
    if (selectedLocation && LOCALITIES_BY_CITY[selectedLocation]) {
      return LOCALITIES_BY_CITY[selectedLocation];
    }
    // All localities combined
    const all = [];
    Object.keys(LOCALITIES_BY_CITY).forEach((city) => {
      LOCALITIES_BY_CITY[city].forEach((item) => {
        all.push({ ...item, city });
      });
    });
    return all;
  }, [selectedLocation]);

  return (
    <DashboardLayout
      title="Find Doctors & Hospitals"
      subtitle="Discover medical practitioners and accredited healthcare facilities near you."
    >
      <div className="space-y-6">
        {/* Academic / Dev Notice Banner */}
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 border border-emerald-200/80 rounded-2xl p-4 flex items-start gap-3.5 shadow-sm">
          <div className="p-2 rounded-xl bg-emerald-600 text-white flex-shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                Live Geolocation & Distance Calculation
              </h4>
              <span className="text-[10px] bg-emerald-200/60 text-emerald-800 font-semibold px-2 py-0.5 rounded-full">
                Real-Time Haversine
              </span>
            </div>
            <p className="text-xs text-emerald-800/90 mt-1 leading-relaxed">
              Distances are <strong>calculated live</strong> relative to your real device GPS, chosen neighborhood, or custom pin dropped anywhere on the map. No static city-center approximations are used.
            </p>
          </div>
        </div>

        {/* Global Error Alert */}
        {error && (
          <Alert
            type="error"
            title="Connection Notice"
            message={error}
            onClose={() => setError('')}
          />
        )}

        {/* Search & Location Controls */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
            {/* Search Keyword */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={
                  activeTab === 'doctors'
                    ? 'Search doctor by name, specialty, hospital, or symptoms...'
                    : 'Search hospital by name, department, or area...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* City Selector */}
            <div className="relative min-w-[160px]">
              <MapPin className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={selectedLocation}
                onChange={(e) => {
                  setSelectedLocation(e.target.value);
                  setSelectedLocality('');
                }}
                className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white appearance-none cursor-pointer"
              >
                <option value="">All Cities</option>
                {locationsList.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            {/* Neighborhood / Locality Dropdown (Sub-city precision) */}
            <div className="relative min-w-[180px]">
              <Compass className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={selectedLocality}
                onChange={handleLocalityChange}
                className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white appearance-none cursor-pointer"
              >
                <option value="">Pick Specific Area / Locality</option>
                {availableLocalities.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name} {item.city ? `(${item.city})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Live GPS Button */}
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={isLocating}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all whitespace-nowrap ${
                userCoords && originLabel.includes('GPS')
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700 shadow-sm'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title="Use current GPS from your device"
            >
              <Crosshair className={`w-4 h-4 ${isLocating ? 'animate-spin text-emerald-600' : 'text-emerald-600'}`} />
              <span>{isLocating ? 'Locating...' : 'Use My GPS'}</span>
            </button>

            {/* Search Submit Button */}
            <button
              type="submit"
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" />
              <span>Search</span>
            </button>
          </form>

          {/* Live Origin Status Banner */}
          <div className="flex flex-wrap items-center justify-between text-xs pt-3 border-t border-slate-100 gap-2">
            <div className="flex items-center gap-2 text-slate-700">
              {userCoords ? (
                <>
                  <span className="flex h-2.5 w-2.5 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600"></span>
                  </span>
                  <span className="font-semibold text-emerald-800">
                    Live Distance Origin:
                  </span>
                  <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded-md font-bold">
                    {originLabel || `${userCoords.latitude.toFixed(3)}, ${userCoords.longitude.toFixed(3)}`}
                  </span>
                  <span className="text-slate-400 text-[11px] hidden sm:inline">
                    (Click anywhere on map or drag red pin to reposition)
                  </span>
                </>
              ) : (
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                  <span>Click <strong>"Use My GPS"</strong>, choose a <strong>neighborhood</strong>, or <strong>click anywhere on the map</strong> to measure live distance.</span>
                </span>
              )}
            </div>

            {userCoords && (
              <button
                type="button"
                onClick={handleClearLocation}
                className="text-rose-600 hover:text-rose-700 font-semibold text-xs flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset Location</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Selection & Map Toggle */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          {/* Doctors vs Hospitals Tabs */}
          <div className="flex items-center p-1 bg-slate-200/80 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => handleTabChange('doctors')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === 'doctors'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Doctors</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  activeTab === 'doctors'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-300 text-slate-700'
                }`}
              >
                {processedDoctors.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('hospitals')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === 'hospitals'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Hospitals</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  activeTab === 'hospitals'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-slate-300 text-slate-700'
                }`}
              >
                {processedHospitals.length}
              </span>
            </button>
          </div>

          {/* Right actions: Map Toggle & Clear Filters */}
          <div className="flex items-center gap-2.5 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMap(!showMap)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
                showMap
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              <span>{showMap ? 'Hide Map' : 'Show Map'}</span>
            </button>
          </div>
        </div>

        {/* Dynamic Filters Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          {activeTab === 'doctors' ? (
            <>
              {/* Specialization */}
              <div className="min-w-[160px]">
                <select
                  value={selectedSpecialization}
                  onChange={(e) => setSelectedSpecialization(e.target.value)}
                  className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="">All Specialties</option>
                  {specializationsList.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </div>

              {/* Consultation Type */}
              <div className="min-w-[140px]">
                <select
                  value={consultationType}
                  onChange={(e) => setConsultationType(e.target.value)}
                  className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="All">All Consultation Modes</option>
                  <option value="In-person">In-person Visit</option>
                  <option value="Virtual">Virtual Video Call</option>
                  <option value="Both">Both (Hybrid)</option>
                </select>
              </div>
            </>
          ) : (
            <>
              {/* Hospital Specialty */}
              <div className="min-w-[170px]">
                <select
                  value={selectedSpecialty}
                  onChange={(e) => setSelectedSpecialty(e.target.value)}
                  className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="">All Departments</option>
                  {hospitalSpecialtiesList.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </div>

              {/* 24/7 Emergency Toggle */}
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none px-3 py-1.5 rounded-lg hover:bg-slate-50 border border-slate-200">
                <input
                  type="checkbox"
                  checked={emergencyOnly}
                  onChange={(e) => setEmergencyOnly(e.target.checked)}
                  className="rounded text-red-600 focus:ring-red-500 h-4 w-4"
                />
                <span>24/7 Emergency Care Only</span>
              </label>
            </>
          )}

          {/* Distance Radius */}
          <div className="min-w-[130px]">
            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              className="w-full text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="All">Radius: Any</option>
              <option value="5">Within 5 km</option>
              <option value="10">Within 10 km</option>
              <option value="25">Within 25 km</option>
              <option value="50">Within 50 km</option>
            </select>
          </div>
        </div>

        {/* Interactive Leaflet Map Section */}
        {showMap && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between text-xs gap-2">
              <span className="font-bold text-slate-700 flex items-center gap-2">
                <MapIcon className="w-4 h-4 text-emerald-600" />
                Interactive OpenStreetMap • Click anywhere to measure live distance
              </span>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span> Doctor
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span> Hospital
                </span>
                <span className="flex items-center gap-1 font-semibold text-rose-600">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600"></span> Live Pin (Draggable)
                </span>
              </div>
            </div>
            <div
              ref={mapContainerRef}
              className="w-full h-80 sm:h-96 z-0"
              style={{ minHeight: '340px' }}
            />
          </div>
        )}

        {/* Results Grid Header */}
        <div className="flex items-center justify-between pt-2">
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            {activeTab === 'doctors'
              ? `Available Physicians (${processedDoctors.length})`
              : `Healthcare Facilities (${processedHospitals.length})`}
          </h3>
          <span className="text-xs text-slate-500">
            {userCoords
              ? `Sorted by live distance from ${originLabel || 'selected point'}`
              : 'Sorted by patient satisfaction rating'}
          </span>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-slate-200"></div>
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-slate-200 rounded w-3/4"></div>
                    <div className="h-3 bg-slate-200 rounded w-1/2"></div>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="h-3 bg-slate-200 rounded"></div>
                  <div className="h-3 bg-slate-200 rounded w-5/6"></div>
                </div>
                <div className="h-9 bg-slate-200 rounded-xl mt-4"></div>
              </div>
            ))}
          </div>
        )}

        {/* Content: Doctors List */}
        {!loading && activeTab === 'doctors' && (
          <>
            {processedDoctors.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-4 shadow-sm">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                  <UserCheck className="w-6 h-6" />
                </div>
                <h4 className="text-base font-bold text-slate-800">
                  No doctors found for the selected search criteria.
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Try widening your distance radius, selecting a different neighborhood, or resetting your active filters.
                </p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 transition-colors inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset All Filters</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {processedDoctors.map((doc) => (
                  <div
                    key={doc.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all flex flex-col justify-between group"
                  >
                    <div className="space-y-3.5">
                      {/* Card Header: Avatar + Name + Specialization */}
                      <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white font-bold text-base flex items-center justify-center flex-shrink-0 shadow-sm shadow-emerald-600/20 group-hover:scale-105 transition-transform">
                          {doc.name.replace('Dr. ', '').charAt(0)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md truncate">
                              {doc.specialization}
                            </span>
                            <div className="flex items-center gap-1 text-xs font-bold text-amber-500 flex-shrink-0">
                              <Star className="w-3.5 h-3.5 fill-amber-400" />
                              <span>{doc.rating}</span>
                            </div>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 mt-1 truncate group-hover:text-emerald-700 transition-colors">
                            {doc.name}
                          </h4>
                          <p className="text-xs text-slate-500 truncate">
                            {doc.hospital}
                          </p>
                        </div>
                      </div>

                      {/* Location & Live Distance Badges */}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-1">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>{doc.location}</span>
                        </span>
                        {doc.liveDistanceKm != null ? (
                          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                            <Navigation className="w-3 h-3 text-emerald-600" />
                            <span>{doc.liveDistanceKm} km live</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">
                            (Pick area on map for live distance)
                          </span>
                        )}
                        <span className="text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full font-medium">
                          {doc.experience} yrs exp
                        </span>
                      </div>

                      {/* Consultation Mode & Fee */}
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-600 truncate">
                          {doc.consultation_type}
                        </span>
                        <span className="font-bold text-emerald-700">
                          ₹{doc.consultation_fee}
                        </span>
                      </div>

                      {/* Availability Schedule */}
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-slate-400 flex-shrink-0" />
                        <span className="truncate">
                          {doc.available_days?.slice(0, 3).join(', ')} • {doc.available_time}
                        </span>
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="pt-4 mt-4 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setSelectedDoctor(doc)}
                        className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-1.5"
                      >
                        <span>View Profile</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Content: Hospitals List */}
        {!loading && activeTab === 'hospitals' && (
          <>
            {processedHospitals.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-4 shadow-sm">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                  <Building2 className="w-6 h-6" />
                </div>
                <h4 className="text-base font-bold text-slate-800">
                  No hospitals found for the selected criteria.
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Try adjusting your distance radius, removing the 24/7 emergency filter, or selecting a broader location.
                </p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition-colors inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset All Filters</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {processedHospitals.map((hosp) => (
                  <div
                    key={hosp.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between group"
                  >
                    <div className="space-y-3.5">
                      {/* Header: Icon + Name + Emergency Badge */}
                      <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-bold text-base flex items-center justify-center flex-shrink-0 shadow-sm shadow-blue-600/20 group-hover:scale-105 transition-transform">
                          <Building2 className="w-6 h-6" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                hosp.emergency_services
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {hosp.emergency_services ? '🚨 24/7 Emergency' : 'Outpatient'}
                            </span>
                            <div className="flex items-center gap-1 text-xs font-bold text-amber-500 flex-shrink-0">
                              <Star className="w-3.5 h-3.5 fill-amber-400" />
                              <span>{hosp.rating}</span>
                            </div>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 mt-1 truncate group-hover:text-blue-700 transition-colors">
                            {hosp.name}
                          </h4>
                          <p className="text-xs text-slate-500 truncate">
                            {hosp.location}
                          </p>
                        </div>
                      </div>

                      {/* Address & Live Distance */}
                      <div className="space-y-1 text-xs text-slate-600">
                        <p className="line-clamp-2 text-slate-600 leading-snug">
                          {hosp.address}
                        </p>
                        <div className="flex items-center gap-2 pt-1 flex-wrap">
                          {hosp.liveDistanceKm != null ? (
                            <span className="text-[11px] font-bold text-blue-800 bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                              <Navigation className="w-3 h-3 text-blue-600" />
                              <span>{hosp.liveDistanceKm} km live</span>
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">
                              (Pick area on map for live distance)
                            </span>
                          )}
                          {hosp.total_beds && (
                            <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                              🛏️ {hosp.total_beds} Beds
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Specialties Preview */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {hosp.specialties?.slice(0, 3).map((spec, i) => (
                          <span
                            key={i}
                            className="text-[10px] bg-slate-100 text-slate-700 font-medium px-2 py-0.5 rounded-md"
                          >
                            {spec}
                          </span>
                        ))}
                        {hosp.specialties?.length > 3 && (
                          <span className="text-[10px] text-slate-400 self-center">
                            +{hosp.specialties.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="pt-4 mt-4 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setSelectedHospital(hosp)}
                        className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-1.5"
                      >
                        <span>View Details</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Doctor Profile Modal */}
        {selectedDoctor && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-xl w-full border border-slate-200 shadow-2xl p-6 sm:p-7 relative my-8 space-y-6 animate-in fade-in zoom-in-95 duration-200">
              {/* Close Button */}
              <button
                type="button"
                onClick={() => setSelectedDoctor(null)}
                className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Profile Header */}
              <div className="flex items-start gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white font-bold text-2xl flex items-center justify-center flex-shrink-0 shadow-md shadow-emerald-600/30">
                  {selectedDoctor.name.replace('Dr. ', '').charAt(0)}
                </div>
                <div className="flex-1 pr-6">
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md">
                    {selectedDoctor.specialization}
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-900 mt-1">
                    {selectedDoctor.name}
                  </h3>
                  <p className="text-xs font-medium text-slate-500">
                    {selectedDoctor.hospital} • {selectedDoctor.location}
                  </p>
                  <div className="flex items-center gap-3 mt-2 text-xs text-slate-600">
                    <span className="flex items-center gap-1 font-bold text-amber-500">
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                      {selectedDoctor.rating} Rating
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-slate-700">
                      {selectedDoctor.experience} Years Experience
                    </span>
                  </div>
                </div>
              </div>

              {/* Bio & Education */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                {selectedDoctor.about && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Professional Overview
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {selectedDoctor.about}
                    </p>
                  </div>
                )}
                {selectedDoctor.education && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Credentials & Qualifications
                    </h4>
                    <p className="text-xs text-slate-700 font-semibold">
                      {selectedDoctor.education}
                    </p>
                  </div>
                )}
              </div>

              {/* Clinic & Availability Information */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400 font-medium block">Consultation Fee</span>
                  <span className="font-bold text-sm text-emerald-700">
                    ₹{selectedDoctor.consultation_fee}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block">Consultation Mode</span>
                  <span className="font-semibold text-slate-800">
                    {selectedDoctor.consultation_type}
                  </span>
                </div>
                <div className="sm:col-span-2 pt-2 border-t border-slate-200/60">
                  <span className="text-slate-400 font-medium block">Available Schedule</span>
                  <span className="font-semibold text-slate-800">
                    {selectedDoctor.available_days?.join(', ')} ({selectedDoctor.available_time})
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-400 font-medium block">Hospital Address</span>
                  <span className="text-slate-700">
                    {selectedDoctor.address || `${selectedDoctor.hospital}, ${selectedDoctor.location}`}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-400 font-medium block">Contact Desk</span>
                  <span className="font-semibold text-slate-800">
                    {selectedDoctor.contact}
                  </span>
                </div>
              </div>

              {/* Milestone 8 Live Appointment Request CTA */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-50 to-indigo-50 border border-teal-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-teal-900 font-bold">
                    <Calendar className="w-4 h-4 text-teal-600" />
                    <span>Schedule Clinical Consultation</span>
                  </div>
                  <p className="text-slate-600 text-[11px] leading-relaxed">
                    Request an in-person or virtual consultation with {selectedDoctor.name}. The doctor reviews and confirms your appointment request.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleOpenBooking(selectedDoctor);
                  }}
                  className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs whitespace-nowrap shadow-sm shadow-teal-600/20 transition-all flex items-center justify-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Request Appointment</span>
                </button>
              </div>

              {/* Action */}
              <div className="flex justify-between items-center pt-2">
                <span className="text-[11px] text-slate-400">
                  Practicing at {selectedDoctor.hospital}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDoctor(null)}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors"
                >
                  Close Profile
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Hospital Details Modal */}
        {selectedHospital && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-xl w-full border border-slate-200 shadow-2xl p-6 sm:p-7 relative my-8 space-y-6 animate-in fade-in zoom-in-95 duration-200">
              {/* Close Button */}
              <button
                type="button"
                onClick={() => setSelectedHospital(null)}
                className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Hospital Header */}
              <div className="flex items-start gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-bold text-2xl flex items-center justify-center flex-shrink-0 shadow-md shadow-blue-600/30">
                  <Building2 className="w-8 h-8" />
                </div>
                <div className="flex-1 pr-6">
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                      selectedHospital.emergency_services
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {selectedHospital.emergency_services ? '🚨 24/7 Level-1 Emergency Care' : 'Specialty Healthcare'}
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-900 mt-1">
                    {selectedHospital.name}
                  </h3>
                  <p className="text-xs font-medium text-slate-500">
                    {selectedHospital.location}
                  </p>
                  <div className="flex items-center gap-3 mt-2 text-xs text-slate-600">
                    <span className="flex items-center gap-1 font-bold text-amber-500">
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                      {selectedHospital.rating} Rating
                    </span>
                    {selectedHospital.total_beds && (
                      <>
                        <span>•</span>
                        <span className="font-semibold text-slate-700">
                          {selectedHospital.total_beds} Inpatient Beds
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Address and Contact Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                <div className="sm:col-span-2">
                  <span className="text-slate-400 font-medium block">Full Address</span>
                  <span className="font-semibold text-slate-800">
                    {selectedHospital.address}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block">Operating Hours</span>
                  <span className="font-semibold text-slate-800">
                    {selectedHospital.operating_hours}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block">Contact Emergency / Helpline</span>
                  <span className="font-bold text-blue-700">
                    {selectedHospital.contact}
                  </span>
                </div>
                {selectedHospital.website && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-200/60">
                    <a
                      href={selectedHospital.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:text-blue-800 font-semibold inline-flex items-center gap-1 text-xs"
                    >
                      <span>Visit Official Facility Website</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              {/* Clinical Departments & Specialties */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Clinical Specialties & Departments
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedHospital.specialties?.map((spec, i) => (
                    <span
                      key={i}
                      className="text-xs bg-blue-50 text-blue-800 border border-blue-100 font-medium px-3 py-1 rounded-lg"
                    >
                      {spec}
                    </span>
                  ))}
                </div>
              </div>

              {/* Action */}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedHospital(null)}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors"
                >
                  Close Details
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Appointment Request Modal */}
        {isBookingModalOpen && bookingDoctor && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl p-6 sm:p-7 relative my-8 space-y-5 animate-in fade-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Request Appointment</h3>
                    <p className="text-xs text-slate-500">Doctor will review and accept your consultation request</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBookingModalOpen(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {bookingSuccess && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Request Sent Successfully</span>
                  </div>
                  <p>{bookingSuccess}</p>
                  <div className="pt-2 flex gap-3">
                    <a
                      href="/appointments"
                      className="inline-flex items-center gap-1 font-bold text-teal-700 hover:underline"
                    >
                      View in My Appointments &rarr;
                    </a>
                    <button
                      type="button"
                      onClick={() => setIsBookingModalOpen(false)}
                      className="text-slate-500 hover:text-slate-800 font-medium"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}

              {bookingError && (
                <Alert
                  type="error"
                  title="Booking Error"
                  message={bookingError}
                  onClose={() => setBookingError('')}
                />
              )}

              {!bookingSuccess && (
                <form onSubmit={handleSendAppointmentRequest} className="space-y-4">
                  {/* Doctor Info Card (Read-only) */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                      {bookingDoctor.name.replace('Dr. ', '').charAt(0)}
                    </div>
                    <div className="overflow-hidden">
                      <h4 className="text-sm font-bold text-slate-800 truncate">{bookingDoctor.name}</h4>
                      <p className="text-xs text-teal-700 font-semibold">{bookingDoctor.specialization} &bull; {bookingDoctor.hospital}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Preferred Date *
                      </label>
                      <input
                        type="date"
                        min={getLocalDateStr(0)}
                        max={getLocalDateStr(365)}
                        value={bookingDate}
                        onChange={(e) => setBookingDate(e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Preferred Time Slot *
                      </label>
                      <select
                        value={bookingTime}
                        onChange={(e) => setBookingTime(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      >
                        <option value="09:00 AM">09:00 AM</option>
                        <option value="10:00 AM">10:00 AM</option>
                        <option value="10:30 AM">10:30 AM</option>
                        <option value="11:30 AM">11:30 AM</option>
                        <option value="02:00 PM">02:00 PM</option>
                        <option value="03:30 PM">03:30 PM</option>
                        <option value="04:30 PM">04:30 PM</option>
                        <option value="05:30 PM">05:30 PM</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Reason for Consultation *
                    </label>
                    <textarea
                      rows="3"
                      value={bookingReason}
                      onChange={(e) => setBookingReason(e.target.value)}
                      required
                      placeholder="Describe your primary symptoms, concerns, or reason for this visit..."
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/60 text-[11px] text-amber-800">
                    &bull; Initial status will be set to <strong>PENDING</strong>. Your doctor will review the slot and accept or suggest an alternative.
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsBookingModalOpen(false)}
                      className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={bookingSubmitting}
                      className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-teal-600/30 disabled:opacity-60 transition-all flex items-center gap-1.5"
                    >
                      {bookingSubmitting ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <span>Send Request</span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default DoctorHospitalDiscoveryPage;
