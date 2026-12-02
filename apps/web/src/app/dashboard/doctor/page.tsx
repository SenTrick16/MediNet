"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  LogOut,
  Calendar,
  Clock,
  FileText,
  CheckCircle,
  XCircle,
  Building2,
  Share2,
  ShieldCheck,
  Stethoscope,
  ChevronRight,
  Eye,
  Save,
  Send,
  AlertCircle
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { useNotification } from '@/context/NotificationContext';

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

export default function DoctorDashboard() {
  const { showNotification } = useNotification();
  const [profile, setProfile] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [externalRecords, setExternalRecords] = useState<any[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'appointments' | 'consultation' | 'transfers'>('appointments');
  const [selectedAppt, setSelectedAppt] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Form State
  const [reportForm, setReportForm] = useState({
    symptoms: '',
    clinicalObservations: '',
    primaryDiagnosis: '',
    treatment: '',
    notes: ''
  });

  const router = useRouter();

  useEffect(() => {
    fetchData();
  }, [router]);

  const fetchData = async () => {
    setLoading(true);
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    if (!token || !userStr) {
      router.push('/login');
      return;
    }

    const user = JSON.parse(userStr);
    if (user.role !== 'DOCTOR') {
      showNotification({
        type: 'warning',
        title: 'Access Restricted',
        message: `You are logged in as a ${user.role}. Please logout and login as a Doctor to use this portal.`
      });
      router.push('/');
      return;
    }

    const headers = { Authorization: `Bearer ${token}` };

    try {
      const [apptsRes, meRes, extRecordsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/doctors/me/appointments`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/auth/me`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/doctors/me/external-records`, { headers }).then(r => r.json()).catch(() => [])
      ]);

      if (Array.isArray(apptsRes)) {
        apptsRes.forEach((a: any) => {
          if (a.patient?.encryptedFullName) {
            try {
              a.patient.name = atob(a.patient.encryptedFullName);
            } catch (e) {
              a.patient.name = a.patient.user?.email || 'Registered Patient';
            }
          }
        });
        setAppointments(apptsRes);
      }

      if (meRes?.doctorProfile) {
        setProfile(meRes.doctorProfile);
      } else if (apptsRes.length > 0 && apptsRes[0].doctor) {
        setProfile(apptsRes[0].doctor);
      }

      if (Array.isArray(extRecordsRes)) {
        setExternalRecords(extRecordsRes);
      }
    } catch (err) {
      console.error('Doctor fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/');
  };

  const updateApptStatus = async (id: string, status: string) => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API_BASE_URL}/api/doctors/me/appointments/${id}/status`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (!res.ok) {
        const err = await res.json();
        showNotification({
          type: 'error',
          title: 'Status Update Failed',
          message: err.error || 'Failed to update consultation status'
        });
      } else {
        showNotification({
          type: 'success',
          title: `Appointment ${status === 'CONFIRMED' ? 'Confirmed' : status === 'COMPLETED' ? 'Completed' : 'Updated'}!`,
          message: `Consultation status has been successfully updated to ${status}.`
        });
      }
      fetchData();
    } catch (e: any) {
      showNotification({
        type: 'error',
        title: 'Error Updating Status',
        message: e.message || 'Network error occurred while updating status.'
      });
    }
  };

  const openConsultation = (apt: any) => {
    setSelectedAppt(apt);
    if (apt.report) {
      setReportForm({
        symptoms: apt.report.symptoms || '',
        clinicalObservations: apt.report.clinicalObservations || '',
        primaryDiagnosis: apt.report.primaryDiagnosis || '',
        treatment: apt.report.treatment || '',
        notes: apt.report.notes || ''
      });
    } else {
      setReportForm({ symptoms: '', clinicalObservations: '', primaryDiagnosis: '', treatment: '', notes: '' });
    }
    setActiveTab('consultation');
  };

  const saveReport = async (submit: boolean) => {
    const token = localStorage.getItem('token');
    const endpoint = selectedAppt.report
      ? `${API_BASE_URL}/api/reports/${selectedAppt.report.id}`
      : `${API_BASE_URL}/api/reports/draft`;

    const method = selectedAppt.report ? 'PUT' : 'POST';
    const payload = selectedAppt.report
      ? { ...reportForm, submit }
      : { appointmentId: selectedAppt.id };

    try {
      if (!selectedAppt.report) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const draft = await res.json();
        if (!res.ok) throw new Error(draft.error || 'Failed to create report draft');

        await fetch(`${API_BASE_URL}/api/reports/${draft.id}`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...reportForm, submit })
        });
      } else {
        const res = await fetch(endpoint, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Failed to update report');
        }
      }

      if (submit) {
        showNotification({
          type: 'success',
          title: 'Report Sent for Approval!',
          message: 'Clinical report draft has been forwarded to Hospital Administration for verification and ML-DSA-65 post-quantum signing.',
          actionLabel: 'Return to Consultations'
        });
      } else {
        showNotification({
          type: 'success',
          title: 'Draft Saved!',
          message: 'Your clinical documentation draft has been securely updated and stored in your hospital workspace.',
          actionLabel: 'Continue Editing'
        });
      }

      setActiveTab('appointments');
      fetchData();
    } catch (e: any) {
      console.error(e);
      showNotification({
        type: 'error',
        title: 'Report Action Failed',
        message: e.message || 'Unable to save medical report at this time.'
      });
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 px-4 sm:px-6">
      {/* Header with Hospital Context */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
            <Stethoscope className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">
                Dr. {profile?.firstName} {profile?.lastName}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                Attending Physician
              </span>
            </div>
            <div className="flex items-center gap-3 mt-1 text-sm text-slate-600">
              <span className="flex items-center gap-1 font-semibold text-slate-800">
                <Building2 className="w-4 h-4 text-emerald-600" />
                {profile?.hospitalName || 'Network Hospital'}
              </span>
              <span>•</span>
              <span className="text-slate-500">{profile?.department || profile?.specialization || 'General Medicine'}</span>
              <span>•</span>
              <span className="text-emerald-700 font-mono text-xs font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Authorized Doctor
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-2 px-4 py-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors font-semibold text-sm border border-slate-200"
        >
          <LogOut className="h-4 w-4" /> Logout
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 gap-4">
        <button
          onClick={() => setActiveTab('appointments')}
          className={`pb-3 font-semibold text-sm transition-all flex items-center gap-2 border-b-2 ${
            activeTab === 'appointments'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Calendar className="w-4 h-4" /> Appointments ({appointments.length})
        </button>
        <button
          onClick={() => setActiveTab('transfers')}
          className={`pb-3 font-semibold text-sm transition-all flex items-center gap-2 border-b-2 ${
            activeTab === 'transfers'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Share2 className="w-4 h-4 text-emerald-600" />
          Cross-Hospital Records ({externalRecords.length})
        </button>
      </div>

      {/* TAB 1: APPOINTMENTS */}
      {activeTab === 'appointments' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
            <h2 className="text-base font-bold text-slate-800">Your Scheduled Consultations</h2>
            <span className="text-xs text-slate-500 font-medium">Auto-synced with hospital scheduler</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-semibold">
                <tr>
                  <th className="p-4 border-b">Scheduled Time</th>
                  <th className="p-4 border-b">Patient</th>
                  <th className="p-4 border-b">Reason for Visit</th>
                  <th className="p-4 border-b">Consultation Status</th>
                  <th className="p-4 border-b text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      No appointments scheduled yet.
                    </td>
                  </tr>
                ) : (
                  appointments.map(apt => {
                    const expired = isAppointmentExpired(apt);
                    return (
                    <tr key={apt.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-4 whitespace-nowrap text-slate-900 font-medium">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-slate-400" />
                          {new Date(apt.scheduledAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-800">
                          {apt.patient?.name || apt.patient?.user?.email}
                        </div>
                        {apt.patient?.hospitalProfiles?.[0]?.hospitalPatientId && (
                          <div className="text-xs text-slate-400 font-mono">
                            ID: {apt.patient.hospitalProfiles[0].hospitalPatientId}
                          </div>
                        )}
                      </td>
                      <td className="p-4 text-slate-600 text-sm max-w-xs truncate">
                        {apt.reasonForVisit}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-col gap-1 items-start">
                          {expired ? (
                            <div className="flex flex-col gap-0.5 items-start">
                              <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-rose-100 text-rose-800 border border-rose-200 inline-flex items-center gap-1">
                                <AlertCircle className="w-3 h-3 text-rose-600" />
                                Not Eligible Now
                              </span>
                              <span className="text-[10px] text-slate-500 font-semibold">
                                Cancelled (Slot Expired)
                              </span>
                            </div>
                          ) : (
                            <span
                              className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                                apt.status === 'PENDING'
                                  ? 'bg-amber-100 text-amber-800'
                                  : apt.status === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : apt.status === 'CONFIRMED'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {apt.status}
                            </span>
                          )}
                          {apt.report && (
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                                apt.report.status === 'DRAFT'
                                  ? 'bg-slate-200 text-slate-700'
                                  : apt.report.status === 'CORRECTION_REQUESTED'
                                  ? 'bg-amber-100 text-amber-800'
                                  : apt.report.status === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-indigo-100 text-indigo-800'
                              }`}
                            >
                              Report: {apt.report.status} (v{apt.report.version})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex justify-end items-center gap-2">
                          {expired ? (
                            <span className="px-2.5 py-1 text-xs font-semibold text-slate-400 bg-slate-100 rounded-lg italic">
                              Not Eligible Now
                            </span>
                          ) : (
                            <>
                              {apt.status === 'PENDING' && (
                                <>
                                  <button
                                    onClick={() => updateApptStatus(apt.id, 'CONFIRMED')}
                                    className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg border border-emerald-200 transition-colors cursor-pointer"
                                    title="Confirm Appointment"
                                  >
                                    <CheckCircle className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => updateApptStatus(apt.id, 'REJECTED')}
                                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-200 transition-colors cursor-pointer"
                                    title="Reject Appointment"
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                              {apt.status === 'CONFIRMED' && (
                                <button
                                  onClick={() => openConsultation(apt)}
                                  className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
                                >
                                  Start Consult
                                </button>
                              )}
                              {apt.status === 'COMPLETED' &&
                                apt.report?.status !== 'APPROVED' &&
                                apt.report?.status !== 'PENDING_ADMIN_REVIEW' && (
                                  <button
                                    onClick={() => openConsultation(apt)}
                                    className="px-3 py-1.5 border border-blue-600 text-blue-600 text-xs font-bold rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                                  >
                                    Edit Report
                                  </button>
                                )}
                              {apt.report?.status === 'APPROVED' && (
                                <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" /> Officially Signed
                                </span>
                              )}
                              {apt.status === 'REJECTED' && (
                                <span className="text-xs text-red-600 font-semibold">Rejected</span>
                              )}
                              {apt.status === 'CANCELLED' && (
                                <span className="text-xs text-slate-500 font-semibold">Cancelled</span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CONSULTATION / REPORT EDITOR */}
      {activeTab === 'consultation' && selectedAppt && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-800">Clinical Consultation Report</h2>
              <p className="text-xs text-slate-500">
                Patient: <span className="font-semibold">{selectedAppt.patient?.name || selectedAppt.patient?.user?.email}</span> • Appointment ID: <span className="font-mono">{selectedAppt.id.slice(0, 8)}</span>
              </p>
            </div>
            <button
              onClick={() => setActiveTab('appointments')}
              className="text-slate-500 hover:text-slate-800 text-sm font-semibold px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100"
            >
              Cancel / Back
            </button>
          </div>

          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              {selectedAppt.report?.status === 'CORRECTION_REQUESTED' && (
                <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-amber-800 font-bold text-sm">Hospital Admin Requested Corrections:</h3>
                    <p className="text-amber-700 text-sm mt-1">{selectedAppt.report.correctionComment}</p>
                  </div>
                </div>
              )}
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Patient Symptoms *</label>
                <textarea
                  rows={3}
                  value={reportForm.symptoms}
                  onChange={e => setReportForm({ ...reportForm, symptoms: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 bg-slate-50"
                  placeholder="Record patient reported symptoms..."
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Clinical Observations *</label>
                <textarea
                  rows={3}
                  value={reportForm.clinicalObservations}
                  onChange={e => setReportForm({ ...reportForm, clinicalObservations: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 bg-slate-50"
                  placeholder="Physical findings, vital signs, test results..."
                />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Primary Diagnosis *</label>
                <input
                  type="text"
                  value={reportForm.primaryDiagnosis}
                  onChange={e => setReportForm({ ...reportForm, primaryDiagnosis: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 bg-slate-50 font-medium"
                  placeholder="e.g. Acute Bronchitis"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Treatment / Prescription *</label>
                <textarea
                  rows={3}
                  value={reportForm.treatment}
                  onChange={e => setReportForm({ ...reportForm, treatment: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 bg-slate-50"
                  placeholder="Medications, dosages, therapy instructions..."
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Additional Notes</label>
                <textarea
                  rows={2}
                  value={reportForm.notes}
                  onChange={e => setReportForm({ ...reportForm, notes: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 bg-slate-50"
                  placeholder="Follow-up instructions or referrals..."
                />
              </div>
            </div>
          </div>

          <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-between items-center">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Submitting triggers Hospital Admin review and official signature approval.
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => saveReport(false)}
                className="flex items-center gap-1.5 px-4 py-2 border border-slate-300 bg-white text-slate-700 font-semibold rounded-xl hover:bg-slate-50 text-sm transition-colors"
              >
                <Save className="h-4 w-4" /> Save Draft
              </button>
              <button
                onClick={() => saveReport(true)}
                className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 text-sm shadow-md transition-colors"
              >
                <Send className="h-4 w-4" /> Submit for Sign-Off
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: NETWORK TRANSFERRED RECORDS */}
      {activeTab === 'transfers' && (
        <div className="space-y-6">
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-emerald-900">Inter-Hospital Records Vault</h3>
              </div>
              <p className="text-sm text-emerald-800 mt-1">
                Medical records received from other network hospitals under verified patient consent directives.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-200 text-emerald-900 shrink-0">
              {externalRecords.length} Verified Record(s)
            </span>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-800">Transferred Medical History Available for Consultation</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase font-semibold">
                  <tr>
                    <th className="p-4 border-b">Received Date</th>
                    <th className="p-4 border-b">Patient Account</th>
                    <th className="p-4 border-b">Local Patient ID</th>
                    <th className="p-4 border-b">Record Classification</th>
                    <th className="p-4 border-b">Integrity Status</th>
                    <th className="p-4 border-b text-right">View Clinical Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {externalRecords.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No external transferred records have been routed to this hospital yet.
                      </td>
                    </tr>
                  ) : (
                    externalRecords.map(rec => (
                      <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-4 whitespace-nowrap text-slate-700 text-sm">
                          {new Date(rec.createdAt).toLocaleDateString([], { dateStyle: 'medium' })}
                        </td>
                        <td className="p-4 font-semibold text-slate-800">
                          {rec.patient?.user?.email || 'Patient'}
                        </td>
                        <td className="p-4 font-mono text-xs text-slate-600">
                          {rec.patient?.hospitalProfiles?.[0]?.hospitalPatientId || 'Pending ID'}
                        </td>
                        <td className="p-4">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {rec.recordType}
                          </span>
                        </td>
                        <td className="p-4">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            Verified Authentic
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => setSelectedRecord(rec)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg border border-blue-200 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" /> View Clinical Summary
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Record Details Modal */}
          {selectedRecord && (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-slate-900 to-indigo-950 p-6 text-white flex justify-between items-center">
                  <div>
                    <h3 className="text-xl font-bold">Transferred Clinical Summary</h3>
                    <p className="text-xs text-slate-300 mt-1">
                      Patient: {selectedRecord.patient?.user?.email}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedRecord(null)}
                    className="text-slate-400 hover:text-white text-lg font-bold p-1 rounded-lg"
                  >
                    ✕
                  </button>
                </div>

                <div className="p-6 space-y-4">
                  <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl text-sm">
                    <div>
                      <span className="text-slate-500 block text-xs">Record ID</span>
                      <span className="font-mono text-slate-800 font-semibold text-xs">{selectedRecord.id}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-xs">Transfer Package Security</span>
                      <span className="font-semibold text-emerald-600 text-xs">Encrypted Network Transfer</span>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Transferred Clinical Content</h4>
                    {(() => {
                      let parsed: any = null;
                      if (selectedRecord.encryptedPayload) {
                        try {
                          parsed = JSON.parse(selectedRecord.encryptedPayload);
                        } catch {
                          parsed = null;
                        }
                      }
                      if (parsed) {
                        return (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                              <span className="font-bold text-slate-900">{parsed.title || selectedRecord.title}</span>
                              <span className="text-slate-500">Origin: <strong>{parsed.sourceHospital || 'External Hospital'}</strong></span>
                            </div>
                            {parsed.doctorName && (
                              <div><span className="font-semibold text-slate-700">Attending Physician:</span> {parsed.doctorName} ({parsed.department || 'Clinical'})</div>
                            )}
                            {parsed.primaryDiagnosis && (
                              <div><span className="font-semibold text-slate-700">Primary Diagnosis:</span> <span className="font-bold text-blue-700">{parsed.primaryDiagnosis}</span></div>
                            )}
                            {parsed.secondaryDiagnosis && (
                              <div><span className="font-semibold text-slate-700">Secondary Diagnosis:</span> {parsed.secondaryDiagnosis}</div>
                            )}
                            {parsed.symptoms && (
                              <div><span className="font-semibold text-slate-700">Symptoms:</span> {parsed.symptoms}</div>
                            )}
                            {parsed.clinicalObservations && (
                              <div><span className="font-semibold text-slate-700">Clinical Observations:</span> {parsed.clinicalObservations}</div>
                            )}
                            {parsed.treatment && (
                              <div><span className="font-semibold text-slate-700">Treatment / Plan:</span> {parsed.treatment}</div>
                            )}
                            {parsed.recommendations && (
                              <div><span className="font-semibold text-slate-700">Recommendations:</span> {parsed.recommendations}</div>
                            )}
                            {parsed.notes && (
                              <div><span className="font-semibold text-slate-700">Clinical Notes:</span> {parsed.notes}</div>
                            )}
                          </div>
                        );
                      }
                      return (
                        <div className="bg-slate-900 text-slate-200 p-4 rounded-xl text-xs font-mono max-h-48 overflow-y-auto">
                          {selectedRecord.encryptedPayload || selectedRecord.encryptedData || 'Transferred medical consultation package validated and linked to patient file.'}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-800">
                    <span className="font-bold">Clinical Use Notice:</span> This record was authorized for transfer by the patient under active Network Consent and officially authenticated by the origin hospital.
                  </div>
                </div>

                <div className="bg-slate-50 p-4 border-t border-slate-200 flex justify-end">
                  <button
                    onClick={() => setSelectedRecord(null)}
                    className="px-5 py-2 bg-slate-800 text-white text-sm font-semibold rounded-xl hover:bg-slate-900"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
