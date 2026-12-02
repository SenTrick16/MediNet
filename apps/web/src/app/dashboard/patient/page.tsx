"use client";

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Calendar, Lock, LogOut, User, Activity, Search, PlusCircle, CheckCircle, Clock, AlertCircle, Building2, ArrowRightLeft, ShieldCheck, CheckCircle2, XCircle, Send } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { useNotification } from '@/context/NotificationContext';

const AVAILABLE_SLOTS = [
  { time: '08:00', label: '08:00 AM', period: 'Morning' },
  { time: '08:30', label: '08:30 AM', period: 'Morning' },
  { time: '09:00', label: '09:00 AM', period: 'Morning' },
  { time: '09:30', label: '09:30 AM', period: 'Morning' },
  { time: '10:00', label: '10:00 AM', period: 'Morning' },
  { time: '10:30', label: '10:30 AM', period: 'Morning' },
  { time: '11:00', label: '11:00 AM', period: 'Morning' },
  { time: '11:30', label: '11:30 AM', period: 'Morning' },
  { time: '12:00', label: '12:00 PM', period: 'Afternoon' },
  { time: '12:30', label: '12:30 PM', period: 'Afternoon' },
  { time: '13:00', label: '01:00 PM', period: 'Afternoon' },
  { time: '13:30', label: '01:30 PM', period: 'Afternoon' },
  { time: '14:00', label: '02:00 PM', period: 'Afternoon' },
  { time: '14:30', label: '02:30 PM', period: 'Afternoon' },
  { time: '15:00', label: '03:00 PM', period: 'Afternoon' },
  { time: '15:30', label: '03:30 PM', period: 'Afternoon' },
  { time: '16:00', label: '04:00 PM', period: 'Evening' },
  { time: '16:30', label: '04:30 PM', period: 'Evening' },
  { time: '17:00', label: '05:00 PM', period: 'Evening' },
  { time: '17:30', label: '05:30 PM', period: 'Evening' },
  { time: '18:00', label: '06:00 PM', period: 'Evening' },
  { time: '18:30', label: '06:30 PM', period: 'Evening' },
  { time: '19:00', label: '07:00 PM', period: 'Evening' },
  { time: '19:30', label: '07:30 PM', period: 'Evening' },
];

const PRESET_CONSULTATION_REASONS = [
  'General Consultation & Routine Checkup',
  'Cardiology / Chest Discomfort / Heart Review',
  'Hypertension & Blood Pressure Review',
  'Diabetes Management & Blood Sugar Follow-up',
  'Fever, Cold, Cough & Respiratory Symptoms',
  'Joint, Back & Musculoskeletal Pain',
  'Skin Rash, Allergy & Dermatological Issue',
  'Headache, Migraine & Neurological Consultation',
  'Gastrointestinal / Stomach Pain & Digestion Issue',
  'Follow-up on Previous Prescription & Lab Reports',
  'Pediatric / Child Wellness Consultation',
  'Other'
];

const isAppointmentExpired = (apt: any) => {
  if (apt.status === 'COMPLETED') return false;
  if (apt.status === 'CANCELLED') {
    if (apt.notes?.toLowerCase().includes('not eligible') || apt.notes?.toLowerCase().includes('expired')) return true;
    if (new Date(apt.scheduledAt).getTime() <= Date.now()) return true;
  }
  const now = Date.now();
  const sched = new Date(apt.scheduledAt).getTime();
  const dur = (apt.durationMinutes || 30) * 60000;
  if (apt.status === 'PENDING' && sched <= now) return true;
  if (apt.status === 'CONFIRMED' && (sched + dur) <= now) return true;
  return false;
};

export default function PatientDashboard() {
  const { showNotification, showConfirm } = useNotification();
  const [profile, setProfile] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [hospitalsDirectory, setHospitalsDirectory] = useState<any[]>([]);
  const [consents, setConsents] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  
  const [activeTab, setActiveTab] = useState<'dashboard' | 'book' | 'history' | 'reports' | 'transfers'>('dashboard');
  
  // Helpers for Asia/Kolkata date and time
  const getKolkataDate = () => {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  };

  const getKolkataTime = () => {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(new Date());
  };

  const getKolkataTimeDisplay = () => {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }).format(new Date());
  };

  const [selectedHospitalId, setSelectedHospitalId] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState('');
  const [selectedDate, setSelectedDate] = useState(getKolkataDate());
  const [selectedTime, setSelectedTime] = useState('');
  const [selectedReasonOption, setSelectedReasonOption] = useState(PRESET_CONSULTATION_REASONS[0]);
  const [customReasonText, setCustomReasonText] = useState('');
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [currentKolkataTime, setCurrentKolkataTime] = useState(getKolkataTime());
  const [currentKolkataTimeDisplay, setCurrentKolkataTimeDisplay] = useState(getKolkataTimeDisplay());
  const [bookingLoading, setBookingLoading] = useState(false);

  // Filter doctors specifically to the selected hospital
  const filteredDoctors = useMemo(() => {
    if (!selectedHospitalId) return [];
    return doctors.filter(
      (d: any) => d.hospitalId === selectedHospitalId || d.hospital?.id === selectedHospitalId
    );
  }, [doctors, selectedHospitalId]);

  // Keep selectedDoctor valid when filteredDoctors changes (e.g. switching hospitals)
  useEffect(() => {
    if (filteredDoctors.length > 0) {
      const isStillInList = filteredDoctors.some((d: any) => d.id === selectedDoctor);
      if (!isStillInList) {
        setSelectedDoctor(filteredDoctors[0].id);
        setSelectedTime('');
      }
    } else {
      setSelectedDoctor('');
      setSelectedTime('');
    }
  }, [filteredDoctors, selectedDoctor]);

  // Enrollment Modal State
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [enrollHospitalId, setEnrollHospitalId] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  // Consent Modal State
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [consentForm, setConsentForm] = useState({
    sourceHospitalId: '',
    destinationHospitalId: '',
    purpose: 'SECOND_OPINION',
    consentScope: 'ALL_RECORDS',
    clinicalReason: '',
    validDays: 30
  });
  const [consentLoading, setConsentLoading] = useState(false);

  // Transfer Modal State
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({
    sourceHospitalId: '',
    destinationHospitalId: '',
    clinicalReason: '',
    transferType: 'SECOND_OPINION',
    consentId: ''
  });
  const [transferLoading, setTransferLoading] = useState(false);

  const router = useRouter();

  // Keep live time updated every 20 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentKolkataTime(getKolkataTime());
      setCurrentKolkataTimeDisplay(getKolkataTimeDisplay());
    }, 20000);
    return () => clearInterval(timer);
  }, []);

  const fetchData = async () => {
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    
    if (!token || !userStr) {
      router.push('/login');
      return;
    }

    const user = JSON.parse(userStr);
    if (user.role !== 'PATIENT') {
      showNotification({
        type: 'warning',
        title: 'Access Restricted',
        message: `You are logged in as a ${user.role}. Please logout and login as a Patient.`
      });
      router.push('/');
      return;
    }

    const headers = { 'Authorization': `Bearer ${token}` };

    try {
      const [prof, rep, appts, docs, hosps, cons, trans] = await Promise.all([
        fetch(`${API_BASE_URL}/api/patients/me`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/patients/me/reports`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/patients/me/appointments`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/doctors`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/auth/hospitals`).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/consent/me`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/transfers/me`, { headers }).then(r => r.json())
      ]);

      if (prof.fullName) prof.name = prof.fullName;
      setProfile(prof);
      if (prof.hospitals && prof.hospitals.length > 0) {
        setSelectedHospitalId(prev => {
          const exists = prof.hospitals.some((h: any) => h.hospitalId === prev);
          return exists ? prev : prof.hospitals[0].hospitalId;
        });
      }
      if (Array.isArray(rep)) setReports(rep);
      if (Array.isArray(appts)) setAppointments(appts);
      if (Array.isArray(docs)) setDoctors(docs);
      if (Array.isArray(hosps)) setHospitalsDirectory(hosps);
      if (Array.isArray(cons)) setConsents(cons);
      if (Array.isArray(trans)) setTransfers(trans);
    } catch(err) {
      console.error('[PATIENT_LOAD_ERROR]', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, [router]);

  // Default selectedHospitalId when profile becomes available
  useEffect(() => {
    if (profile?.hospitals && profile.hospitals.length > 0 && !selectedHospitalId) {
      setSelectedHospitalId(profile.hospitals[0].hospitalId);
    }
  }, [profile, selectedHospitalId]);

  // Fetch booked slots whenever selectedDoctor or selectedDate changes
  useEffect(() => {
    if (!selectedDoctor || !selectedDate) {
      setBookedSlots([]);
      return;
    }
    const token = localStorage.getItem('token');
    fetch(`${API_BASE_URL}/api/doctors/${selectedDoctor}/booked-slots?date=${selectedDate}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data && data.bookedSlots) {
          setBookedSlots(data.bookedSlots);
        } else {
          setBookedSlots([]);
        }
      })
      .catch(() => setBookedSlots([]));
  }, [selectedDoctor, selectedDate]);

  const todayStr = getKolkataDate();
  const isSelectedDateToday = selectedDate === todayStr;

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/');
  };

  const handleBook = async (e: any) => {
    e.preventDefault();
    const isOtherReason = selectedReasonOption === 'Other';
    const finalReason = isOtherReason ? customReasonText.trim() : selectedReasonOption;

    if (!selectedHospitalId) {
      showNotification({
        type: 'warning',
        title: 'Hospital Selection Required',
        message: 'Please select a hospital branch for your consultation appointment.'
      });
      return;
    }

    if (!selectedDoctor) {
      showNotification({
        type: 'warning',
        title: 'Doctor Selection Required',
        message: 'Please select an attending specialist from the medical directory.'
      });
      return;
    }

    if (!selectedDate || !selectedTime) {
      showNotification({
        type: 'warning',
        title: 'Slot Selection Required',
        message: 'Please choose both a consultation date and an available 30-minute time slot.'
      });
      return;
    }

    if (!finalReason) {
      showNotification({
        type: 'warning',
        title: 'Consultation Reason Required',
        message: isOtherReason ? 'Please describe your clinical symptoms or consultation reason in the box provided.' : 'Please select a consultation category.'
      });
      return;
    }

    const liveKolkataTime = getKolkataTime();
    if (selectedDate === todayStr && selectedTime <= liveKolkataTime) {
      showNotification({
        type: 'error',
        title: 'Time Slot Expired',
        message: `The time slot ${selectedTime} has already passed today (${getKolkataTimeDisplay()} IST). Please select a future time slot.`
      });
      return;
    }

    if (bookedSlots.includes(selectedTime)) {
      showNotification({
        type: 'warning',
        title: 'Time Slot Reserved',
        message: 'This appointment slot has already been reserved for this specialist. Please choose another available slot.'
      });
      return;
    }

    setBookingLoading(true);
    const token = localStorage.getItem('token');
    const scheduledAt = `${selectedDate}T${selectedTime}`;

    try {
      const res = await fetch(`${API_BASE_URL}/api/patients/me/appointments`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ doctorId: selectedDoctor, scheduledAt, reasonForVisit: finalReason })
      });
      const data = await res.json();
      if (res.ok) {
        showNotification({
          type: 'success',
          title: 'Appointment Booked!',
          message: 'Your consultation request has been submitted to the attending physician. View details in your History tab.',
          actionLabel: 'View Schedule'
        });
        setSelectedTime('');
        setSelectedReasonOption(PRESET_CONSULTATION_REASONS[0]);
        setCustomReasonText('');
        fetchData();
        setActiveTab('history');
      } else {
        showNotification({
          type: 'error',
          title: 'Booking Request Rejected',
          message: data.error || 'The system could not confirm this appointment slot.'
        });
      }
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Booking Error',
        message: err.message || 'Network error occurred while booking appointment.'
      });
    } finally {
      setBookingLoading(false);
    }
  };

  const handleEnrollHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollHospitalId) return;

    setEnrolling(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/auth/join-hospital`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ hospitalId: enrollHospitalId })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to enroll');

      showNotification({
        type: 'success',
        title: 'Enrolled in Hospital Network!',
        message: data.message || 'You have been successfully registered with this hospital branch.'
      });
      setShowEnrollModal(false);
      setEnrollHospitalId('');
      fetchData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Enrollment Error',
        message: err.message || 'Unable to complete hospital branch registration.'
      });
    } finally {
      setEnrolling(false);
    }
  };

  const handleGrantConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (consentForm.sourceHospitalId === consentForm.destinationHospitalId) {
      showNotification({
        type: 'warning',
        title: 'Invalid Hospital Route',
        message: 'Source and destination hospitals cannot be identical.'
      });
      return;
    }

    setConsentLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/consent`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(consentForm)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to grant consent');

      showNotification({
        type: 'success',
        title: 'Consent Granted & Transfer Initiated!',
        message: 'Your consent directive and inter-hospital transfer request have been submitted. The source hospital admin can now dispatch your records.'
      });
      setShowConsentModal(false);
      fetchData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Consent Authorization Failed',
        message: err.message || 'Unable to register consent directive.'
      });
    } finally {
      setConsentLoading(false);
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    const confirmed = await showConfirm({
      title: 'Revoke Consent Directive?',
      message: 'Are you sure you want to revoke this consent directive? Subsequent transfers under this consent will be blocked immediately.',
      confirmText: 'Revoke Consent',
      cancelText: 'Keep Active',
      type: 'danger'
    });

    if (!confirmed) return;

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/consent/${consentId}/revoke`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revoke consent');

      showNotification({
        type: 'info',
        title: 'Consent Revoked',
        message: 'Consent directive has been immediately revoked. Future transfers are disabled.'
      });
      fetchData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Revocation Error',
        message: err.message || 'Failed to revoke consent directive.'
      });
    }
  };

  const handleRequestTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (transferForm.sourceHospitalId === transferForm.destinationHospitalId) {
      showNotification({
        type: 'warning',
        title: 'Invalid Hospital Route',
        message: 'Source and destination hospitals cannot be the same.'
      });
      return;
    }

    setTransferLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/transfers/request`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(transferForm)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to request transfer');

      showNotification({
        type: 'success',
        title: 'Transfer Requested!',
        message: 'Inter-hospital transfer requested successfully! Source hospital staff will review and dispatch records.'
      });
      setShowTransferModal(false);
      fetchData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Transfer Request Failed',
        message: err.message || 'Unable to request records transfer.'
      });
    } finally {
      setTransferLoading(false);
    }
  };

  const isOtherReason = selectedReasonOption === 'Other';
  const isReasonValid = isOtherReason ? customReasonText.trim().length > 0 : Boolean(selectedReasonOption);
  const isFormValid = Boolean(selectedHospitalId && selectedDoctor && selectedDate && selectedTime && isReasonValid);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      
      {/* Patient Header with Multi-Hospital Identifiers */}
      <div className="bg-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border border-slate-800">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase tracking-wider">
              Patient Portal
            </span>
            <span className="text-xs text-slate-400">Verified Patient Account</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Welcome, {profile?.name || 'Patient'}
          </h1>
          
          {/* Connected Hospitals */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-slate-400 font-semibold">Enrolled Hospitals:</span>
            {profile?.hospitals?.map((h: any) => (
              <span key={h.hospitalId} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200">
                <Building2 className="h-3 w-3 text-blue-400" />
                <span>{h.hospitalName}</span>
                <span className="font-mono text-blue-300 font-bold text-[11px] bg-slate-900/60 px-1 rounded">({h.hospitalPatientId})</span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowEnrollModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Enroll in Another Hospital</span>
          </button>
          <button
            onClick={handleLogout}
            className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold transition-all border border-slate-700 flex items-center gap-1.5"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 text-sm font-semibold overflow-x-auto pb-1">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'dashboard' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <User className="h-4 w-4" />
          <span>Patient Profile</span>
        </button>
        <button
          onClick={() => setActiveTab('book')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'book' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>Book Appointment</span>
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'history' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>Appointments ({appointments.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'reports' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>Medical Reports ({reports.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('transfers')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'transfers' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ArrowRightLeft className="h-4 w-4" />
          <span>Consent & Transfers ({consents.length + transfers.length})</span>
        </button>
      </div>

      {/* Tab 1: Profile & Identity */}
      {activeTab === 'dashboard' && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
            <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <span>Patient Profile & Contact Information</span>
            </h3>
            <p className="text-xs text-slate-500">
              Your official patient records registered across the healthcare network.
            </p>
            <div className="space-y-3 pt-2 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-slate-400 font-semibold uppercase">Full Legal Name</div>
                <div className="font-bold text-sm text-slate-900 mt-0.5">{profile?.name || 'N/A'}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-slate-400 font-semibold uppercase">Email Account</div>
                <div className="font-mono text-sm text-slate-900 mt-0.5">{profile?.email || 'N/A'}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-slate-400 font-semibold uppercase">Date of Birth</div>
                <div className="font-medium text-sm text-slate-800 mt-0.5">{profile?.dateOfBirth || 'Not provided'}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-slate-400 font-semibold uppercase">Phone Number</div>
                <div className="font-medium text-sm text-slate-800 mt-0.5">{profile?.phoneNumber || 'Not provided'}</div>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                <Building2 className="h-5 w-5 text-blue-600" />
                <span>Connected Hospital Memberships</span>
              </h3>
              <button
                onClick={() => setShowEnrollModal(true)}
                className="text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg"
              >
                + Join Another
              </button>
            </div>
            <p className="text-xs text-slate-500">
              You maintain sovereign records across these healthcare institutions:
            </p>
            <div className="space-y-3 pt-2">
              {profile?.hospitals?.map((h: any) => (
                <div key={h.hospitalId} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{h.hospitalName}</div>
                    <div className="text-xs text-slate-500">{h.city} • Code: {h.hospitalCode}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-black font-mono px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                      {h.hospitalPatientId}
                    </div>
                    <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">Active Patient</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Book Appointment */}
      {activeTab === 'book' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">Schedule Consultation</h2>
            <p className="text-xs text-slate-500 mt-1">Select your treatment hospital, an active doctor, and a reserved consultation slot.</p>
          </div>

          <form onSubmit={handleBook} className="space-y-6">
            {/* Step 1: Hospital-First Selection */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  <span>1. Select Hospital for Treatment</span>
                </label>
                <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100">
                  {profile?.hospitals?.length || 0} Connected {profile?.hospitals?.length === 1 ? 'Hospital' : 'Hospitals'}
                </span>
              </div>

              {(!profile?.hospitals || profile.hospitals.length === 0) ? (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center justify-between">
                  <span>You are not enrolled in any hospital yet. Please enroll in a hospital first to book an appointment.</span>
                  <button
                    type="button"
                    onClick={() => setShowEnrollModal(true)}
                    className="px-3 py-1.5 bg-amber-700 text-white font-bold rounded-lg hover:bg-amber-800 transition-colors ml-3 shrink-0"
                  >
                    + Enroll in Hospital
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Connected Hospital Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {profile.hospitals.map((h: any) => {
                      const isSelected = selectedHospitalId === h.hospitalId;
                      const hospitalDocsCount = doctors.filter(
                        (d: any) => d.hospitalId === h.hospitalId || d.hospital?.id === h.hospitalId
                      ).length;

                      return (
                        <button
                          key={h.hospitalId}
                          type="button"
                          onClick={() => {
                            setSelectedHospitalId(h.hospitalId);
                            setSelectedTime('');
                          }}
                          className={`p-4 rounded-xl border text-left transition-all relative flex flex-col justify-between ${
                            isSelected
                              ? 'bg-blue-50/80 border-blue-600 ring-2 ring-blue-500/20 text-blue-950 shadow-sm'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60 text-slate-700'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-bold text-sm text-slate-900">{h.hospitalName}</span>
                              {isSelected ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-black text-blue-700 bg-blue-100/90 px-2 py-0.5 rounded-full shrink-0">
                                  <CheckCircle2 className="h-3 w-3" /> Selected
                                </span>
                              ) : null}
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              {h.city} • Code: <span className="font-mono font-semibold">{h.hospitalCode}</span>
                            </div>
                          </div>
                          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                            <span className="text-blue-700 font-mono font-bold bg-slate-100 px-1.5 py-0.5 rounded">
                              {h.hospitalPatientId}
                            </span>
                            <span className="text-slate-500 font-medium">
                              {hospitalDocsCount} {hospitalDocsCount === 1 ? 'Doctor' : 'Doctors'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dropdown Alternative */}
                  <select
                    value={selectedHospitalId}
                    onChange={(e) => {
                      setSelectedHospitalId(e.target.value);
                      setSelectedTime('');
                    }}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs bg-slate-50 font-medium text-slate-700"
                  >
                    {profile.hospitals.map((h: any) => (
                      <option key={h.hospitalId} value={h.hospitalId}>
                        {h.hospitalName} ({h.city} — {h.hospitalCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Step 2: Attending Doctor (Filtered to Selected Hospital) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  2. Select Attending Doctor
                </label>
                <span className="text-[11px] text-slate-500">
                  {filteredDoctors.length} {filteredDoctors.length === 1 ? 'Doctor' : 'Doctors'} available at selected hospital
                </span>
              </div>

              {filteredDoctors.length === 0 ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500">
                  No doctors are currently available at the selected hospital. Please choose another hospital above.
                </div>
              ) : (
                <select
                  required
                  value={selectedDoctor}
                  onChange={e => setSelectedDoctor(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm bg-slate-50 font-medium text-slate-900"
                >
                  {filteredDoctors.map(d => (
                    <option key={d.id} value={d.id}>
                      Dr. {d.firstName} {d.lastName} — {d.department?.name || 'General Medicine'}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Step 3: Appointment Date */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                3. Appointment Date
              </label>
              <input
                type="date"
                required
                min={getKolkataDate()}
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="w-full border border-slate-300 rounded-xl p-3 text-sm bg-slate-50 font-medium"
              />
            </div>

            {/* Step 4: Time Slot */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                4. Time Slot (30 min increments)
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {AVAILABLE_SLOTS.map(slot => {
                  const isPast = isSelectedDateToday && slot.time <= currentKolkataTime;
                  const isBooked = bookedSlots.includes(slot.time);
                  const isSelected = selectedTime === slot.time;

                  return (
                    <button
                      key={slot.time}
                      type="button"
                      disabled={isPast || isBooked}
                      onClick={() => setSelectedTime(slot.time)}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                        isSelected ? 'bg-blue-600 text-white border-blue-600 shadow-sm' :
                        isPast || isBooked ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed' :
                        'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                      }`}
                    >
                      <div>{slot.label}</div>
                      <div className="text-[10px] font-normal mt-0.5">
                        {isPast ? 'Passed' : isBooked ? 'Booked' : 'Open'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 5: Reason for Consultation (Pre-select + Other with Open Input Box) */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                5. Reason for Consultation
              </label>
              <p className="text-xs text-slate-500">
                Choose a pre-selected consultation category, or select &quot;Other&quot; to describe specific symptoms.
              </p>

              {/* Pre-select Dropdown */}
              <select
                value={selectedReasonOption}
                onChange={e => {
                  setSelectedReasonOption(e.target.value);
                  if (e.target.value !== 'Other') {
                    setCustomReasonText('');
                  }
                }}
                className="w-full border border-slate-300 rounded-xl p-3 text-sm bg-slate-50 font-medium text-slate-900"
              >
                {PRESET_CONSULTATION_REASONS.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>

              {/* Quick-Selection Chips */}
              <div className="flex flex-wrap gap-2 pt-1">
                {PRESET_CONSULTATION_REASONS.slice(0, 5).concat(['Other']).map(chip => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setSelectedReasonOption(chip);
                      if (chip !== 'Other') setCustomReasonText('');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                      selectedReasonOption === chip
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {chip === 'Other' ? '+ Other (Specify Below)' : chip.split(' / ')[0]}
                  </button>
                ))}
              </div>

              {/* Custom Reason Box / Dialog if 'Other' is selected */}
              {selectedReasonOption === 'Other' && (
                <div className="p-4 bg-blue-50/70 border-2 border-blue-300 rounded-2xl space-y-2.5 mt-3 shadow-sm animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-blue-950 uppercase tracking-wider flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4 text-blue-600" />
                      <span>Specify Reason for Consultation</span>
                    </label>
                    <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                      Custom Clinical Note
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={customReasonText}
                    onChange={e => setCustomReasonText(e.target.value)}
                    placeholder="Describe your specific symptoms, medical concerns, or reasons for seeing the doctor..."
                    className="w-full border border-blue-300 rounded-xl p-3 text-sm bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
                  />
                  <p className="text-[11px] text-slate-500">
                    Your attending doctor will review this description prior to your consultation.
                  </p>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!isFormValid || bookingLoading}
              className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md transition-all disabled:opacity-40"
            >
              {bookingLoading ? 'Requesting Appointment...' : 'Confirm Appointment'}
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: Appointments History */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-200">
            <h3 className="font-bold text-lg text-slate-900">Appointment History</h3>
            <p className="text-xs text-slate-500">Upcoming and past clinical consultations.</p>
          </div>
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="p-4">Hospital</th>
                <th className="p-4">Doctor</th>
                <th className="p-4">Date & Time</th>
                <th className="p-4">Reason</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {appointments.map(a => {
                const expired = isAppointmentExpired(a);
                return (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="p-4 font-bold text-slate-900">{a.hospital?.name || 'Hospital'}</td>
                  <td className="p-4 font-medium text-slate-800">Dr. {a.doctor?.firstName} {a.doctor?.lastName}</td>
                  <td className="p-4 font-mono text-slate-600">{new Date(a.scheduledAt).toLocaleString()}</td>
                  <td className="p-4 text-slate-700">{a.reasonForVisit}</td>
                  <td className="p-4">
                    {expired ? (
                      <div className="flex flex-col gap-0.5 items-start">
                        <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-rose-100 text-rose-800 border border-rose-200 inline-flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 text-rose-600" />
                          Not Eligible Now
                        </span>
                        <span className="text-[10px] text-slate-500 font-semibold">
                          Cancelled (Time Passed)
                        </span>
                      </div>
                    ) : (
                      <span className={`px-2.5 py-1 text-xs font-bold rounded-full ${
                        a.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
                        a.status === 'CONFIRMED' ? 'bg-blue-100 text-blue-800' :
                        a.status === 'PENDING' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {a.status}
                      </span>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Medical Reports */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200">
              <h3 className="font-bold text-lg text-slate-900">Approved Medical Reports</h3>
              <p className="text-xs text-slate-500">Clinical summaries officially approved and signed by attending doctors.</p>
            </div>

            {reports.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-sm">No medical reports available yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.map(r => (
                  <div key={r.id} className="p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:bg-slate-50/60 transition-colors">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                          {r.hospital?.name || 'Hospital'}
                        </span>
                        <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Officially Signed</span>
                        </span>
                      </div>
                      <h4 className="font-bold text-base text-slate-900">{r.primaryDiagnosis || 'Medical Consultation Report'}</h4>
                      <p className="text-xs text-slate-500">
                        Physician: Dr. {r.doctor?.firstName} {r.doctor?.lastName} ({r.doctor?.department?.name || 'General'})
                      </p>
                      <div className="text-[11px] text-slate-400 font-mono">Date: {new Date(r.createdAt).toLocaleDateString()}</div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => router.push('/verify')}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        Verify Report
                      </button>
                      <button
                        onClick={async () => {
                          const token = localStorage.getItem('token');
                          const res = await fetch(`${API_BASE_URL}/api/reports/${r.id}/download`, {
                            headers: { 'Authorization': `Bearer ${token}` }
                          });
                          const data = await res.json();
                          if (res.ok && data.documentBase64) {
                            const link = document.createElement('a');
                            link.href = `data:application/pdf;base64,${data.documentBase64}`;
                            link.download = `Report_${r.id.substring(0,8)}.pdf`;
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                          } else {
                            showNotification({
                              type: 'error',
                              title: 'Download Failed',
                              message: 'Failed to download report PDF. Please try again or contact hospital administration.'
                            });
                          }
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all"
                      >
                        Download PDF
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: Consent & Inter-Hospital Record Transfers */}
      {activeTab === 'transfers' && (
        <div className="space-y-6">
          {/* Section 1: Consent Directives */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-blue-600" />
                  <span>My Inter-Hospital Consent Directives</span>
                </h3>
                <p className="text-xs text-slate-500">
                  You hold sovereign control over your medical records. Directives authorize purpose-bound record exchanges.
                </p>
              </div>
              <button
                onClick={() => setShowConsentModal(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Grant New Consent</span>
              </button>
            </div>

            {consents.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">No active consent directives granted yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {consents.map(c => (
                  <div key={c.id} className="py-4 flex justify-between items-center text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                          c.consentStatus === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                        }`}>
                          {c.consentStatus}
                        </span>
                        <span className="font-bold text-slate-900">{c.sourceHospital?.name} ➔ {c.destinationHospital?.name}</span>
                      </div>
                      <div className="text-slate-500 mt-1">
                        Purpose: <strong className="text-slate-700">{c.purpose}</strong> • Scope: {c.consentScope}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Expires: {c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : 'N/A'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {c.consentStatus === 'APPROVED' && (!c.transfers || c.transfers.length === 0 || c.transfers.every((t: any) => t.transferStatus === 'CANCELLED' || t.transferStatus === 'REJECTED')) && (
                        <button
                          onClick={() => {
                            setTransferForm({
                              consentId: c.id,
                              sourceHospitalId: c.sourceHospitalId,
                              destinationHospitalId: c.destinationHospitalId,
                              clinicalReason: c.purpose === 'EMERGENCY' ? 'Emergency medical care record transfer' : `${c.purpose.replace(/_/g, ' ')} record transfer`,
                              transferType: c.purpose === 'EMERGENCY' ? 'EMERGENCY' : (c.purpose === 'SECOND_OPINION' ? 'SECOND_OPINION' : 'PERMANENT_TRANSFER')
                            });
                            setShowTransferModal(true);
                          }}
                          className="text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3 py-1.5 rounded-lg flex items-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Initiate Transfer</span>
                        </button>
                      )}
                      {c.consentStatus === 'APPROVED' && (
                        <button
                          onClick={() => handleRevokeConsent(c.id)}
                          className="text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg"
                        >
                          Revoke Consent
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: Transfers List */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                  <ArrowRightLeft className="h-5 w-5 text-purple-600" />
                  <span>Inter-Hospital Record Transfers</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Track clinical record transfers authorized between network hospitals.
                </p>
              </div>
              <button
                onClick={() => setShowTransferModal(true)}
                className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Request Record Transfer</span>
              </button>
            </div>

            {transfers.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">No transfers initiated yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {transfers.map(t => (
                  <div key={t.id} className="py-4 flex justify-between items-center text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                          t.transferStatus === 'RECEIVED' ? 'bg-emerald-100 text-emerald-800' :
                          t.transferStatus === 'DISPATCHED' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {t.transferStatus}
                        </span>
                        <span className="font-bold text-slate-900">{t.sourceHospital?.name} ➔ {t.destinationHospital?.name}</span>
                      </div>
                      <div className="text-slate-600">Reason: {t.clinicalReason}</div>
                      <div className="text-[11px] text-slate-400">Requested: {new Date(t.requestedAt).toLocaleString()}</div>
                    </div>

                    <div className="text-right">
                      {t.transferStatus === 'RECEIVED' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Verified & Ingested</span>
                        </span>
                      )}
                      {t.transferStatus === 'DISPATCHED' && (
                        <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                          Dispatched to Destination
                        </span>
                      )}
                      {t.transferStatus === 'REQUESTED' && (
                        <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                          Awaiting Source Dispatch
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Enroll in Another Hospital */}
      {showEnrollModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900 mb-1">Enroll in Another Hospital</h3>
            <p className="text-xs text-slate-500 mb-4">
              Select an affiliated hospital in the national network to generate your unique hospital patient identifier.
            </p>

            <form onSubmit={handleEnrollHospital} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Hospital *</label>
                <select
                  required
                  value={enrollHospitalId}
                  onChange={e => setEnrollHospitalId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-slate-50 font-medium"
                >
                  <option value="">Choose Hospital...</option>
                  {hospitalsDirectory.map(h => (
                    <option key={h.id} value={h.id}>{h.name} ({h.hospitalCode}) — {h.city}</option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEnrollModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enrolling || !enrollHospitalId}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {enrolling ? 'Enrolling...' : 'Confirm Enrollment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Grant Transfer Consent */}
      {showConsentModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900 mb-1">Grant Inter-Hospital Consent</h3>
            <p className="text-xs text-slate-500 mb-4">
              Authorize a secure, purpose-bound transfer of your medical records from one hospital to another.
            </p>

            <form onSubmit={handleGrantConsent} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Source Hospital (Sharing From) *</label>
                <select
                  required
                  value={consentForm.sourceHospitalId}
                  onChange={e => setConsentForm({ ...consentForm, sourceHospitalId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
                >
                  <option value="">Select Source Hospital...</option>
                  {hospitalsDirectory.map(h => (
                    <option key={h.id} value={h.id}>{h.name} ({h.hospitalCode})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Destination Hospital (Sending To) *</label>
                <select
                  required
                  value={consentForm.destinationHospitalId}
                  onChange={e => setConsentForm({ ...consentForm, destinationHospitalId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
                >
                  <option value="">Select Destination Hospital...</option>
                  {hospitalsDirectory.map(h => (
                    <option key={h.id} value={h.id}>{h.name} ({h.hospitalCode})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Purpose of Clinical Exchange *</label>
                <select
                  value={consentForm.purpose}
                  onChange={e => setConsentForm({ ...consentForm, purpose: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
                >
                  <option value="SECOND_OPINION">Second Opinion Consultation</option>
                  <option value="TRANSFER_OF_CARE">Transfer of Care</option>
                  <option value="CONTINUING_TREATMENT">Continuing Treatment</option>
                  <option value="EMERGENCY">Emergency Response</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Clinical Reason / Purpose Note</label>
                <input
                  type="text"
                  value={consentForm.clinicalReason}
                  onChange={e => setConsentForm({ ...consentForm, clinicalReason: e.target.value })}
                  placeholder="e.g. Emergency medical care record transfer"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Validity (Days) *</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={consentForm.validDays}
                  onChange={e => setConsentForm({ ...consentForm, validDays: parseInt(e.target.value, 10) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConsentModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={consentLoading || !consentForm.sourceHospitalId || !consentForm.destinationHospitalId}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {consentLoading ? 'Submitting...' : 'Grant Consent & Request Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Request Record Transfer */}
      {showTransferModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900 mb-1">Request Record Transfer</h3>
            <p className="text-xs text-slate-500 mb-4">
              Initiate transfer of clinical records under your pre-authorized consent directive.
            </p>

            <form onSubmit={handleRequestTransfer} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Valid Consent Directive *</label>
                <select
                  required
                  value={transferForm.consentId}
                  onChange={e => {
                    const c = consents.find(item => item.id === e.target.value);
                    if (c) {
                      setTransferForm({
                        ...transferForm,
                        consentId: c.id,
                        sourceHospitalId: c.sourceHospitalId,
                        destinationHospitalId: c.destinationHospitalId
                      });
                    } else {
                      setTransferForm({ ...transferForm, consentId: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 font-medium"
                >
                  <option value="">Choose Consent...</option>
                  {consents.filter(c => c.consentStatus === 'APPROVED').map(c => (
                    <option key={c.id} value={c.id}>
                      {c.sourceHospital?.name} ➔ {c.destinationHospital?.name} ({c.purpose})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Clinical Reason *</label>
                <input
                  type="text"
                  required
                  value={transferForm.clinicalReason}
                  onChange={e => setTransferForm({ ...transferForm, clinicalReason: e.target.value })}
                  placeholder="e.g. Cardiology second opinion consultation"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={transferLoading || !transferForm.consentId}
                  className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold disabled:opacity-50"
                >
                  {transferLoading ? 'Requesting...' : 'Initiate Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
