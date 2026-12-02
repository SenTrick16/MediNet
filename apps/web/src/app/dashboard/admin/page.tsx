"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, Activity, FileText, ShieldCheck, RotateCcw, AlertOctagon, UserPlus, Users, Building2, ArrowRightLeft, Send, CheckCircle2, AlertTriangle, Key } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { useNotification } from '@/context/NotificationContext';

export default function AdminDashboard() {
  const { showNotification, showConfirm } = useNotification();
  const [profile, setProfile] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [incomingTransfers, setIncomingTransfers] = useState<any[]>([]);
  const [outgoingTransfers, setOutgoingTransfers] = useState<any[]>([]);
  const [patientConsents, setPatientConsents] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  
  const [activeTab, setActiveTab] = useState<'reports' | 'doctors' | 'transfers' | 'audit'>('reports');
  const [transferSubTab, setTransferSubTab] = useState<'outgoing' | 'incoming' | 'consents'>('outgoing');
  
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [correctionComment, setCorrectionComment] = useState('');
  const [signingId, setSigningId] = useState<string | null>(null);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [receivingId, setReceivingId] = useState<string | null>(null);

  // New doctor form state
  const [newDoctor, setNewDoctor] = useState({ firstName: '', lastName: '', email: '', password: '', departmentId: '' });
  const [creatingDoctor, setCreatingDoctor] = useState(false);
  const [doctorError, setDoctorError] = useState('');
  const [emailCollisionNotice, setEmailCollisionNotice] = useState<{
    isCollision: boolean;
    baseEmail?: string;
    resolvedEmail?: string;
    manualConflict?: boolean;
    takenByName?: string;
  }>({ isCollision: false });

  const getHospitalDomain = (hosp?: any) => {
    if (!hosp) return 'hospital.org';

    // 1. If hospital was registered with an official email (e.g. contact@fortis.org, info@max.org)
    if (hosp.email && typeof hosp.email === 'string' && hosp.email.includes('@')) {
      const parts = hosp.email.split('@');
      if (parts[1] && parts[1].includes('.')) {
        return parts[1].toLowerCase().trim();
      }
    }

    // 2. Known static core hospital aliases
    const name = (hosp.name || '').toLowerCase();
    const code = (hosp.hospitalCode || '').toUpperCase();
    if (name.includes('city care') || code === 'CCH-001') return 'citycare.org';
    if (name.includes('apollo') || code === 'ADH-002') return 'apollo.org';
    if (name.includes('sunrise') || code === 'SMC-003') return 'sunrise.org';
    if (name.includes('lifeline') || code === 'LLH-004') return 'lifeline.org';

    // 3. Dynamic automatic domain generation for ANY newly onboarded hospital
    // Strips common noise words (hospital, healthcare, clinic) and creates a clean slug ending in .org
    const cleanName = name
      .replace(/\s*(hospital|healthcare|medical center|centre|clinic|health|care|institute|foundation)\s*/gi, '')
      .replace(/[^a-z0-9]/g, '');

    return `${cleanName || 'hospital'}.org`;
  };

  // Progressive collision resolution engine
  const calculateDoctorEmail = (
    firstName: string,
    lastName: string,
    domain: string,
    existingDocs: any[]
  ): { email: string; collision: boolean; baseEmail?: string } => {
    const cleanFirst = (firstName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanLast = (lastName || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    if (!cleanFirst) {
      return { email: '', collision: false };
    }

    const baseEmail = `dr.${cleanFirst}@${domain}`;
    const existingEmails = new Set(
      existingDocs
        .map(d => (d.user?.email || d.email || '').toLowerCase().trim())
        .filter(Boolean)
    );

    // If base email is available
    if (!existingEmails.has(baseEmail)) {
      return { email: baseEmail, collision: false, baseEmail };
    }

    // Base email is ALREADY TAKEN! Collision detected!
    // Progressive resolution using characters of surname:
    let candidate = baseEmail;
    let found = false;

    if (cleanLast) {
      for (let i = 1; i <= cleanLast.length; i++) {
        candidate = `dr.${cleanFirst}.${cleanLast.slice(0, i)}@${domain}`;
        if (!existingEmails.has(candidate)) {
          found = true;
          break;
        }
      }
    }

    if (!found) {
      // If surname characters are exhausted or duplicate continues, append incrementing numbers
      const prefix = cleanLast ? `dr.${cleanFirst}.${cleanLast}` : `dr.${cleanFirst}`;
      let counter = 1;
      while (!found) {
        candidate = `${prefix}${counter}@${domain}`;
        if (!existingEmails.has(candidate)) {
          found = true;
          break;
        }
        counter++;
      }
    }

    return { email: candidate, collision: true, baseEmail };
  };

  const handleDoctorNameChange = (field: 'firstName' | 'lastName', value: string) => {
    const updated = { ...newDoctor, [field]: value };
    const domain = getHospitalDomain(profile?.hospital);
    
    const result = calculateDoctorEmail(updated.firstName, updated.lastName, domain, doctors);
    updated.email = result.email;
    setNewDoctor(updated);

    if (result.collision) {
      const existingDoc = doctors.find(d => (d.user?.email || '').toLowerCase() === result.baseEmail?.toLowerCase());
      const takenByName = existingDoc ? `Dr. ${existingDoc.firstName} ${existingDoc.lastName}` : 'an existing doctor';
      setEmailCollisionNotice({
        isCollision: true,
        baseEmail: result.baseEmail,
        resolvedEmail: result.email,
        manualConflict: false,
        takenByName
      });
    } else {
      setEmailCollisionNotice({ isCollision: false });
    }
  };

  const handleManualEmailChange = (val: string) => {
    const typed = val.toLowerCase().trim();
    setNewDoctor({ ...newDoctor, email: typed });

    const conflict = doctors.find(d => (d.user?.email || '').toLowerCase() === typed);
    if (conflict) {
      setEmailCollisionNotice({
        isCollision: true,
        manualConflict: true,
        baseEmail: typed,
        takenByName: `Dr. ${conflict.firstName} ${conflict.lastName}`
      });
    } else {
      setEmailCollisionNotice({ isCollision: false });
    }
  };
  
  const router = useRouter();

  useEffect(() => {
    fetchData();
  }, [router]);

  const fetchData = async () => {
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    if (!token || !userStr) { router.push('/login'); return; }

    const user = JSON.parse(userStr);
    if (user.role !== 'HOSPITAL_ADMIN' && user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
      showNotification({
        type: 'warning',
        title: 'Access Restricted',
        message: `You are logged in as a ${user.role}. Please logout and login as a Hospital Admin.`
      });
      router.push('/');
      return;
    }

    const selectedHospitalId = localStorage.getItem('selectedHospitalId');
    const headers: Record<string, string> = { 'Authorization': `Bearer ${token}` };
    if (selectedHospitalId) {
      headers['x-hospital-id'] = selectedHospitalId;
    }

    try {
      const [prof, reps, st, docs, depts, inTrans, outTrans, consents, logs] = await Promise.all([
        fetch(`${API_BASE_URL}/api/admin/me`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/admin/reports/pending`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/admin/stats`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/admin/doctors`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/admin/departments`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/admin/transfers/incoming`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/admin/transfers/outgoing`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/admin/transfers/consents`, { headers }).then(r => r.json()).catch(() => []),
        fetch(`${API_BASE_URL}/api/admin/audit-logs`, { headers }).then(r => r.json())
      ]);

      setProfile(prof);
      if (Array.isArray(reps)) setReports(reps);
      setStats(st || {});
      if (Array.isArray(docs)) setDoctors(docs);
      if (Array.isArray(depts)) setDepartments(depts);
      if (Array.isArray(inTrans)) setIncomingTransfers(inTrans);
      if (Array.isArray(outTrans)) setOutgoingTransfers(outTrans);
      if (Array.isArray(consents)) setPatientConsents(consents);
      if (Array.isArray(logs)) {
        // Enforce strict hospital-staff tenant isolation: exclude platform superadmin actions
        const hospitalStaffOnly = logs.filter(
          l => l.role !== 'SUPER_ADMIN' &&
               l.user?.role !== 'SUPER_ADMIN' &&
               !l.user?.email?.toLowerCase().includes('superadmin')
        );
        setAuditLogs(hospitalStaffOnly);
      }
    } catch(err) {
      console.error('[ADMIN_FETCH_ERROR]', err);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('selectedHospitalId');
    router.push('/');
  };

  const handleSign = async (id: string) => {
    try {
      setSigningId(id);
      const token = localStorage.getItem('token');
      const selectedHospitalId = localStorage.getItem('selectedHospitalId');
      const headers: Record<string, string> = { 'Authorization': `Bearer ${token}` };
      if (selectedHospitalId) headers['x-hospital-id'] = selectedHospitalId;

      const res = await fetch(`${API_BASE_URL}/api/reports/${id}/sign`, {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (res.ok) {
        showNotification({
          type: 'success',
          title: 'Report Approved & Signed!',
          message: 'The medical report has been officially approved and sealed with an ML-DSA-65 post-quantum digital signature.'
        });
        fetchData();
      } else {
        showNotification({
          type: 'error',
          title: 'Report Signing Failed',
          message: data.error || 'Server error while signing report.'
        });
      }
    } catch(e: any) {
      showNotification({
        type: 'error',
        title: 'Signing Error',
        message: e.message || 'Error occurred while signing report.'
      });
    } finally {
      setSigningId(null);
    }
  };

  const handleCorrection = async () => {
    if (!selectedReportId || !correctionComment) return;
    try {
      const token = localStorage.getItem('token');
      const selectedHospitalId = localStorage.getItem('selectedHospitalId');
      const headers: Record<string, string> = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };
      if (selectedHospitalId) headers['x-hospital-id'] = selectedHospitalId;

      const res = await fetch(`${API_BASE_URL}/api/reports/${selectedReportId}/correction`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ comment: correctionComment })
      });
      if (res.ok) {
        showNotification({
          type: 'info',
          title: 'Correction Requested',
          message: 'The clinical report has been returned to the attending doctor with your revision instructions.'
        });
        setSelectedReportId(null);
        setCorrectionComment('');
        fetchData();
      }
    } catch(e: any) {
      showNotification({
        type: 'error',
        title: 'Correction Request Failed',
        message: e.message
      });
    }
  };

  const handleReject = async (id: string) => {
    const confirmed = await showConfirm({
      title: 'Reject Medical Report?',
      message: 'Are you sure you want to reject this clinical report draft? The report will be permanently archived.',
      confirmText: 'Reject Report',
      cancelText: 'Cancel',
      type: 'danger'
    });
    if (!confirmed) return;

    try {
      const token = localStorage.getItem('token');
      const selectedHospitalId = localStorage.getItem('selectedHospitalId');
      const headers: Record<string, string> = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };
      if (selectedHospitalId) headers['x-hospital-id'] = selectedHospitalId;

      const res = await fetch(`${API_BASE_URL}/api/reports/${id}/reject`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ comment: 'Administratively rejected' })
      });
      if (res.ok) {
        showNotification({
          type: 'warning',
          title: 'Report Rejected',
          message: 'The clinical report draft has been rejected and marked inactive.'
        });
        fetchData();
      }
    } catch(e: any) {
      showNotification({
        type: 'error',
        title: 'Rejection Error',
        message: e.message
      });
    }
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingDoctor(true);
    setDoctorError('');

    try {
      const token = localStorage.getItem('token');
      const selectedHospitalId = localStorage.getItem('selectedHospitalId');
      const headers: Record<string, string> = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      };
      if (selectedHospitalId) headers['x-hospital-id'] = selectedHospitalId;

      const res = await fetch(`${API_BASE_URL}/api/admin/doctors`, {
        method: 'POST',
        headers,
        body: JSON.stringify(newDoctor)
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.suggestedEmail) {
          setEmailCollisionNotice({
            isCollision: true,
            baseEmail: newDoctor.email,
            resolvedEmail: data.suggestedEmail,
            manualConflict: false
          });
        }
        throw new Error(data.error || 'Failed to create doctor');
      }

      showNotification({
        type: 'success',
        title: 'Doctor Onboarded!',
        message: `Staff credentials for Dr. ${newDoctor.firstName} ${newDoctor.lastName} created and active.`
      });
      setNewDoctor({ firstName: '', lastName: '', email: '', password: '', departmentId: '' });
      setEmailCollisionNotice({ isCollision: false });
      fetchData();
    } catch (err: any) {
      setDoctorError(err.message);
      showNotification({
        type: 'error',
        title: 'Registration Rejected',
        message: err.message
      });
    } finally {
      setCreatingDoctor(false);
    }
  };

  const toggleDoctorStatus = async (id: string, currentStatus: boolean) => {
    try {
      const token = localStorage.getItem('token');
      const selectedHospitalId = localStorage.getItem('selectedHospitalId');
      const headers: Record<string, string> = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      };
      if (selectedHospitalId) headers['x-hospital-id'] = selectedHospitalId;

      const res = await fetch(`${API_BASE_URL}/api/admin/doctors/${id}/status`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ isActive: !currentStatus })
      });

      if (!res.ok) throw new Error('Failed to update doctor status');
      showNotification({
        type: 'info',
        title: 'Physician Status Updated',
        message: `Doctor account has been marked ${!currentStatus ? 'ACTIVE' : 'INACTIVE'}.`
      });
      fetchData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Status Update Error',
        message: err.message
      });
    }
  };

  const handleDispatchTransfer = async (transferId: string) => {
    const confirmed = await showConfirm({
      title: 'Dispatch Patient Records?',
      message: 'Encrypt and dispatch patient records to destination hospital via secure post-quantum transfer protocol?',
      confirmText: 'Dispatch Records',
      cancelText: 'Cancel',
      type: 'info'
    });

    if (!confirmed) return;

    try {
      setDispatchingId(transferId);
      const token = localStorage.getItem('token');
      const selectedHospitalId = localStorage.getItem('selectedHospitalId');
      const headers: Record<string, string> = { 'Authorization': `Bearer ${token}` };
      if (selectedHospitalId) headers['x-hospital-id'] = selectedHospitalId;

      const res = await fetch(`${API_BASE_URL}/api/transfers/${transferId}/dispatch`, {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch transfer');

      showNotification({
        type: 'success',
        title: 'Records Dispatched!',
        message: 'Patient records packaged with ML-KEM-768 encryption and dispatched to destination hospital.'
      });
      fetchData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Transfer Dispatch Failed',
        message: err.message
      });
    } finally {
      setDispatchingId(null);
    }
  };

  const handleReceiveTransfer = async (transferId: string) => {
    const confirmed = await showConfirm({
      title: 'Verify & Ingest Transfer?',
      message: 'Verify post-quantum cryptographic signature and ingest patient clinical package into local hospital records?',
      confirmText: 'Ingest Records',
      cancelText: 'Cancel',
      type: 'info'
    });

    if (!confirmed) return;

    try {
      setReceivingId(transferId);
      const token = localStorage.getItem('token');
      const selectedHospitalId = localStorage.getItem('selectedHospitalId');
      const headers: Record<string, string> = { 'Authorization': `Bearer ${token}` };
      if (selectedHospitalId) headers['x-hospital-id'] = selectedHospitalId;

      const res = await fetch(`${API_BASE_URL}/api/transfers/${transferId}/receive`, {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to receive transfer');

      showNotification({
        type: 'success',
        title: 'Transfer Ingested!',
        message: 'Incoming patient records successfully validated and ingested into hospital database.'
      });
      fetchData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Transfer Receipt Failed',
        message: err.message
      });
    } finally {
      setReceivingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Super Admin Switch-View Notice */}
      {typeof window !== 'undefined' && localStorage.getItem('selectedHospitalId') && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 px-5 py-3 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 shadow-xs">
          <div className="flex items-center gap-2.5 text-xs font-bold">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
            <span>Viewing as Super Administrator: <strong>{profile?.hospital?.name || 'Selected Hospital'}</strong></span>
          </div>
          <button
            onClick={() => {
              localStorage.removeItem('selectedHospitalId');
              router.push('/dashboard/superadmin');
            }}
            className="text-xs font-bold text-amber-900 bg-amber-200/70 hover:bg-amber-200 px-3 py-1.5 rounded-lg border border-amber-300 transition-colors cursor-pointer"
          >
            ← Return to Super Admin Control Center
          </button>
        </div>
      )}

      {/* Top Banner / Hospital Tenant Context */}
      <div className="bg-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-blue-500/20 text-blue-300 border border-blue-500/30 uppercase tracking-wider font-mono">
              {profile?.hospital?.hospitalCode || 'HOSPITAL'}
            </span>
            <span className="text-xs text-slate-400">Hospital Administration</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            {profile?.hospital?.name || 'Hospital Administration'}
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            Hospital Director: <span className="font-semibold text-slate-300">{profile?.firstName} {profile?.lastName}</span> ({profile?.user?.email})
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={handleLogout} className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold transition-all border border-slate-700 flex items-center gap-1.5 cursor-pointer">
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Tenant Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Enrolled Patients</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalPatients ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">This Hospital</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Doctors</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalDoctors ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Active Medical Staff</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pending Reports</div>
          <div className="text-2xl font-black text-amber-600 mt-1">{stats.pendingReports ?? 0}</div>
          <div className="text-[11px] text-amber-600 font-semibold mt-0.5">Awaiting Review</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Incoming Transfers</div>
          <div className="text-2xl font-black text-blue-600 mt-1">{stats.incomingTransfers ?? 0}</div>
          <div className="text-[11px] text-blue-600 font-semibold mt-0.5">From Other Hospitals</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Approved Reports</div>
          <div className="text-2xl font-black text-emerald-600 mt-1">{stats.approvedReports ?? 0}</div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">Officially Signed</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 text-sm font-semibold">
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'reports' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>Pending Medical Reports ({reports.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('doctors')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'doctors' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Hospital Doctors ({doctors.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('transfers')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'transfers' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ArrowRightLeft className="h-4 w-4" />
          <span>Inter-Hospital Transfers ({incomingTransfers.length + outgoingTransfers.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'audit' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Audit Logs</span>
        </button>
      </div>

      {/* Tab 1: Pending Reports */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Medical Reports Pending Review</h3>
                <p className="text-xs text-slate-500">Examine clinical diagnosis and approve official signed medical reports.</p>
              </div>
            </div>

            {reports.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-sm">
                No reports are currently awaiting administrative review in this hospital.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.map(r => (
                  <div key={r.id} className="p-6 hover:bg-slate-50/60 transition-colors flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                          {r.status}
                        </span>
                        <span className="text-xs text-slate-400">Version {r.version}</span>
                      </div>
                      <h4 className="font-bold text-base text-slate-900">
                        {r.primaryDiagnosis || 'Clinical Report Draft'}
                      </h4>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        <span className="font-semibold">Symptoms/Notes:</span> {r.symptoms || r.clinicalObservations || 'No clinical notes provided'}
                      </p>
                      <div className="text-xs text-slate-500 flex items-center gap-4 pt-1">
                        <span>Attending Doctor: <strong className="text-slate-700">Dr. {r.doctor?.firstName} {r.doctor?.lastName}</strong> ({r.doctor?.department?.name || 'General'})</span>
                        <span>Date: {new Date(r.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setSelectedReportId(r.id)}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors"
                      >
                        Request Correction
                      </button>
                      <button
                        onClick={() => handleReject(r.id)}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleSign(r.id)}
                        disabled={signingId === r.id}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>{signingId === r.id ? 'Signing Report...' : 'Approve & Sign Report'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Hospital Doctors */}
      {activeTab === 'doctors' && (
        <div className="grid md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h3 className="font-bold text-lg text-slate-900 mb-1">Onboard Doctor</h3>
            <p className="text-xs text-slate-500 mb-4">Add a new specialist to your hospital medical staff.</p>

            {doctorError && (
              <div className="bg-red-50 text-red-700 p-3 rounded-xl mb-4 text-xs font-semibold border border-red-200">
                {doctorError}
              </div>
            )}

            <form onSubmit={handleCreateDoctor} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={newDoctor.firstName}
                    onChange={e => handleDoctorNameChange('firstName', e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    placeholder="e.g. Vikram"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={newDoctor.lastName}
                    onChange={e => handleDoctorNameChange('lastName', e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    placeholder="e.g. Sharma"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block font-bold text-slate-700">Official Doctor Email *</label>
                  <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                    dr.&#123;firstName&#125;@{getHospitalDomain(profile?.hospital)}
                  </span>
                </div>
                <input
                  type="email"
                  required
                  value={newDoctor.email}
                  onChange={e => handleManualEmailChange(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-xl font-mono text-xs text-slate-900 transition-colors ${
                    emailCollisionNotice.isCollision
                      ? emailCollisionNotice.manualConflict
                        ? 'border-red-400 bg-red-50/50 focus:border-red-500 focus:bg-white'
                        : 'border-amber-400 bg-amber-50/40 focus:border-amber-500 focus:bg-white'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                  placeholder={`dr.vikram@${getHospitalDomain(profile?.hospital)}`}
                />

                {/* Progressive Collision Warning Notice */}
                {emailCollisionNotice.isCollision && !emailCollisionNotice.manualConflict && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mt-2 text-xs text-amber-900 flex items-start gap-2 shadow-sm animate-fadeIn">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-amber-900">Email Handle Collision Detected</p>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Email <span className="font-mono font-semibold underline">{emailCollisionNotice.baseEmail}</span> is already taken by {emailCollisionNotice.takenByName || 'an active doctor'}.
                      </p>
                      <div className="text-[11px] text-emerald-800 font-medium flex items-center gap-1.5 flex-wrap pt-0.5">
                        <span>Progressive collision resolver generated unique handle:</span>
                        <span className="font-mono font-bold bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded border border-emerald-300">
                          {emailCollisionNotice.resolvedEmail}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Manual Collision Warning Notice */}
                {emailCollisionNotice.isCollision && emailCollisionNotice.manualConflict && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-3 mt-2 text-xs text-red-900 flex items-start gap-2 shadow-sm animate-fadeIn">
                    <AlertOctagon className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-red-900">Email Already Registered</p>
                      <p className="text-[11px] text-red-800 mt-0.5">
                        <span className="font-mono font-semibold">{emailCollisionNotice.baseEmail}</span> is already assigned to {emailCollisionNotice.takenByName || 'a doctor in this hospital'}. Please enter a unique email handle.
                      </p>
                    </div>
                  </div>
                )}

                {!emailCollisionNotice.isCollision && (
                  <p className="text-[10px] text-slate-500 mt-1">
                    Standard format: <strong>dr.&#123;firstName&#125;@{getHospitalDomain(profile?.hospital)}</strong> (Progressive surname characters are automatically appended if the first name is already taken).
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Default Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newDoctor.password}
                  onChange={e => setNewDoctor({ ...newDoctor, password: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono"
                  placeholder="Doctor@123"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block font-bold text-slate-700">Hospital Department *</label>
                  <span className="text-[10px] font-semibold text-slate-500">{departments.length} Departments Available</span>
                </div>
                <select
                  required
                  value={newDoctor.departmentId}
                  onChange={e => setNewDoctor({ ...newDoctor, departmentId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-slate-800 text-xs font-medium cursor-pointer"
                >
                  <option value="">Select Department ({departments.length} available)...</option>
                  {departments.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={creatingDoctor}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs mt-3 disabled:opacity-50 transition-all shadow-sm cursor-pointer"
              >
                {creatingDoctor ? 'Registering Doctor...' : 'Onboard Doctor'}
              </button>
            </form>
          </div>

          <div className="md:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-200">
              <h3 className="font-bold text-lg text-slate-900">Hospital Medical Roster</h3>
              <p className="text-xs text-slate-500">Physicians licensed to consult patients and draft clinical reports in this hospital.</p>
            </div>
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="p-4">Name</th>
                  <th className="p-4">Department</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {doctors.map(d => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="p-4 font-bold text-slate-900">Dr. {d.firstName} {d.lastName}</td>
                    <td className="p-4 font-medium text-slate-700">{d.department?.name || 'General'}</td>
                    <td className="p-4 font-mono text-slate-500">{d.user?.email}</td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded-full font-bold ${d.user?.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                        {d.user?.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => toggleDoctorStatus(d.id, d.user?.isActive)}
                        className={`font-bold hover:underline ${d.user?.isActive ? 'text-red-600' : 'text-emerald-600'}`}
                      >
                        {d.user?.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Inter-Hospital Transfers */}
      {activeTab === 'transfers' && (
        <div className="space-y-6">
          <div className="flex border-b border-slate-200 space-x-2 text-xs font-bold">
            <button
              onClick={() => setTransferSubTab('outgoing')}
              className={`px-4 py-2 border-b-2 transition-all ${
                transferSubTab === 'outgoing' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Outgoing Requests ({outgoingTransfers.length})
            </button>
            <button
              onClick={() => setTransferSubTab('incoming')}
              className={`px-4 py-2 border-b-2 transition-all ${
                transferSubTab === 'incoming' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Incoming Records ({incomingTransfers.length})
            </button>
            <button
              onClick={() => setTransferSubTab('consents')}
              className={`px-4 py-2 border-b-2 transition-all ${
                transferSubTab === 'consents' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Patient Directives ({patientConsents.length})
            </button>
          </div>

          {transferSubTab === 'incoming' ? (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-6 border-b border-slate-200">
                <h3 className="font-bold text-lg text-slate-900">Incoming Medical Record Transfers</h3>
                <p className="text-xs text-slate-500">Records transferred from other network hospitals under verified patient consent.</p>
              </div>

              {incomingTransfers.length === 0 ? (
                <div className="p-12 text-center text-slate-500 text-sm">No incoming record transfers found.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {incomingTransfers.map(t => (
                    <div key={t.id} className="p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                            t.transferStatus === 'RECEIVED' ? 'bg-emerald-100 text-emerald-800' :
                            t.transferStatus === 'DISPATCHED' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {t.transferStatus}
                          </span>
                          <span className="text-xs text-slate-400">Transfer Type: {t.transferType}</span>
                        </div>
                        <h4 className="font-bold text-base text-slate-900">
                          Source: {t.sourceHospital?.name} ({t.sourceHospital?.hospitalCode})
                        </h4>
                        <div className="text-xs text-slate-700 font-semibold flex items-center gap-2">
                          <span>Patient: {t.patientName || t.patientEmail || 'Registered Patient'}</span>
                          {t.patientHospitalId && (
                            <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono text-[11px]">
                              ID: {t.patientHospitalId}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600"><span className="font-semibold">Reason:</span> {t.clinicalReason}</p>
                        <div className="text-[11px] text-slate-400">Requested: {new Date(t.requestedAt).toLocaleString()}</div>
                      </div>

                      <div>
                        {t.transferStatus === 'DISPATCHED' && (
                          <button
                            onClick={() => handleReceiveTransfer(t.id)}
                            disabled={receivingId === t.id}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-sm flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            <span>{receivingId === t.id ? 'Ingesting...' : 'Verify & Receive Transfer'}</span>
                          </button>
                        )}
                        {t.transferStatus === 'RECEIVED' && (
                          <div className="flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Verified & Ingested into Records</span>
                          </div>
                        )}
                        {t.transferStatus === 'REQUESTED' && (
                          <div className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
                            Awaiting Source Hospital Dispatch
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : transferSubTab === 'outgoing' ? (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-6 border-b border-slate-200">
                <h3 className="font-bold text-lg text-slate-900">Outgoing Medical Record Transfers</h3>
                <p className="text-xs text-slate-500">Record transfers requested from this hospital to other hospitals in the network.</p>
              </div>

              {outgoingTransfers.length === 0 ? (
                <div className="p-12 text-center text-slate-500 text-sm">No outgoing record transfers found.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {outgoingTransfers.map(t => (
                    <div key={t.id} className="p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                            t.transferStatus === 'DISPATCHED' || t.transferStatus === 'RECEIVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {t.transferStatus}
                          </span>
                          <span className="text-xs text-slate-400">Transfer Type: {t.transferType}</span>
                        </div>
                        <h4 className="font-bold text-base text-slate-900">
                          Destination: {t.destinationHospital?.name} ({t.destinationHospital?.hospitalCode})
                        </h4>
                        <div className="text-xs text-slate-700 font-semibold flex items-center gap-2">
                          <span>Patient: {t.patientName || t.patientEmail || 'Registered Patient'}</span>
                          {t.patientHospitalId && (
                            <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono text-[11px]">
                              ID: {t.patientHospitalId}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600"><span className="font-semibold">Reason:</span> {t.clinicalReason}</p>
                        <div className="text-[11px] text-slate-400">Requested: {new Date(t.requestedAt).toLocaleString()}</div>
                      </div>

                      <div>
                        {t.transferStatus === 'REQUESTED' && (
                          <button
                            onClick={() => handleDispatchTransfer(t.id)}
                            disabled={dispatchingId === t.id}
                            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-sm flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-4 w-4" />
                            <span>{dispatchingId === t.id ? 'Dispatching...' : 'Dispatch Transfer Package'}</span>
                          </button>
                        )}
                        {t.transferStatus === 'DISPATCHED' && (
                          <div className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200">
                            Dispatched (Awaiting Destination Verification)
                          </div>
                        )}
                        {t.transferStatus === 'RECEIVED' && (
                          <div className="flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Successfully Received by Destination</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-6 border-b border-slate-200">
                <h3 className="font-bold text-lg text-slate-900">Active Patient Consent Directives</h3>
                <p className="text-xs text-slate-500">Legal consent authorizations granted by patients involving this hospital.</p>
              </div>

              {patientConsents.length === 0 ? (
                <div className="p-12 text-center text-slate-500 text-sm">No patient consent directives recorded.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {patientConsents.map(c => (
                    <div key={c.id} className="p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                            c.consentStatus === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                          }`}>
                            {c.consentStatus}
                          </span>
                          <span className="text-xs text-slate-400">Purpose: {c.purpose}</span>
                        </div>
                        <h4 className="font-bold text-base text-slate-900">
                          Route: {c.sourceHospital?.name} ➔ {c.destinationHospital?.name}
                        </h4>
                        <div className="text-xs text-slate-700 font-semibold">
                          Patient: {c.patientName || c.patientEmail || 'Registered Patient'}
                        </div>
                        <div className="text-xs text-slate-500">
                          Scope: <strong>{c.consentScope}</strong> • Expires: {c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : 'N/A'}
                        </div>
                      </div>

                      <div className="text-right text-xs">
                        {c.transfers && c.transfers.length > 0 ? (
                          <div className="bg-purple-50 text-purple-700 border border-purple-200 px-3 py-1.5 rounded-lg font-semibold">
                            {c.transfers.length} Transfer(s) Linked ({c.transfers[0].transferStatus})
                          </div>
                        ) : (
                          <div className="bg-slate-50 text-slate-600 px-3 py-1.5 rounded-lg font-medium">
                            Authorized (No Transfer Yet)
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Hospital Audit Logs */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-lg text-slate-900">Hospital Security Audit Trail</h3>
              <p className="text-xs text-slate-500">Tenant-isolated record of internal hospital events ({profile?.hospital?.name || 'Hospital Staff'}).</p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200 w-fit">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
              <span>Hospital Internal Activity Only</span>
            </div>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              No audit logs recorded within this hospital yet.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="p-4">Timestamp</th>
                  <th className="p-4">Action</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Staff User</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {auditLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="p-4 font-mono text-slate-500">{new Date(log.timestamp).toLocaleString()}</td>
                    <td className="p-4 font-mono font-bold text-blue-700">{log.action}</td>
                    <td className="p-4 font-semibold text-slate-700">{log.role}</td>
                    <td className="p-4 text-slate-600 font-mono">{log.user?.email || log.userId}</td>
                    <td className="p-4">
                      <span className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${log.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                        {log.success ? 'SUCCESS' : 'FAILED'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Modal: Request Correction */}
      {selectedReportId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-2">Request Correction</h3>
            <p className="text-xs text-slate-500 mb-4">Explain the clinical corrections or amendments required by the doctor before signing.</p>
            <textarea
              rows={4}
              placeholder="e.g. Please clarify dosage instructions and specify follow-up consultation date."
              className="w-full border border-slate-300 rounded-xl p-3 text-sm mb-4 focus:ring-2 focus:ring-amber-500 bg-slate-50"
              value={correctionComment}
              onChange={e => setCorrectionComment(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedReportId(null)} className="px-4 py-2 text-xs text-slate-600 font-bold hover:bg-slate-100 rounded-lg">Cancel</button>
              <button onClick={handleCorrection} className="px-4 py-2 text-xs bg-amber-600 text-white font-bold hover:bg-amber-700 rounded-lg">Send to Doctor</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
