"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Users,
  FileText,
  LogOut,
  PlusCircle,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  Stethoscope,
  Activity,
  Calendar,
  RotateCw
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { useNotification } from '@/context/NotificationContext';

export default function SuperAdminDashboard() {
  const { showNotification } = useNotification();
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState<any>({});
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Active Tab: 3 clean, essential tabs
  const [activeTab, setActiveTab] = useState<'hospitals' | 'admins' | 'audit'>('hospitals');

  // Hospital Administrators Sub-views and Selection
  const [adminViewMode, setAdminViewMode] = useState<'by_hospital' | 'all'>('by_hospital');
  const [selectedHospitalForAdmins, setSelectedHospitalForAdmins] = useState<string>('');
  const [togglingAdminId, setTogglingAdminId] = useState<string | null>(null);

  // Activity Audit Sub-views and Selection
  const [auditViewMode, setAuditViewMode] = useState<'by_hospital' | 'all'>('by_hospital');
  const [selectedHospitalForAudit, setSelectedHospitalForAudit] = useState<string>('');
  const [auditLoading, setAuditLoading] = useState<boolean>(false);

  // Modal States
  const [showOnboardModal, setShowOnboardModal] = useState(false);
  const [onboardForm, setOnboardForm] = useState({
    name: '', hospitalCode: '', address: '', city: '', state: '', phone: '', email: '', description: ''
  });
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [onboardMessage, setOnboardMessage] = useState('');

  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminForm, setAdminForm] = useState({
    email: '', password: '', firstName: '', lastName: '', hospitalId: ''
  });
  const [adminLoading, setAdminLoading] = useState(false);

  const getHospitalDomain = (hosp?: any) => {
    if (!hosp) return 'hospital.org';
    if (hosp.email && typeof hosp.email === 'string' && hosp.email.includes('@')) {
      const parts = hosp.email.split('@');
      if (parts[1] && parts[1].includes('.')) return parts[1].toLowerCase().trim();
    }
    const name = (hosp.name || '').toLowerCase();
    const code = (hosp.hospitalCode || '').toUpperCase();
    if (name.includes('city care') || code === 'CCH-001') return 'citycare.org';
    if (name.includes('apollo') || code === 'ADH-002') return 'apollo.org';
    if (name.includes('sunrise') || code === 'SMC-003') return 'sunrise.org';
    if (name.includes('lifeline') || code === 'LLH-004') return 'lifeline.org';
    const cleanName = name
      .replace(/\s*(hospital|healthcare|medical center|centre|clinic|health|care|institute|foundation)\s*/gi, '')
      .replace(/[^a-z0-9]/g, '');
    return `${cleanName || 'hospital'}.org`;
  };

  const router = useRouter();

  useEffect(() => {
    fetchInitialData();
  }, [router]);

  const fetchInitialData = async () => {
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    if (!token || !userStr) { router.push('/login'); return; }

    const user = JSON.parse(userStr);
    if (user.role !== 'SUPER_ADMIN' && !user.isSuperAdmin) {
      showNotification({
        type: 'warning',
        title: 'Access Restricted',
        message: 'You do not have Super Admin platform privileges.'
      });
      router.push('/');
      return;
    }

    const headers = { 'Authorization': `Bearer ${token}` };

    try {
      const [statsRes, hospRes, adminRes, auditRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/super-admin/stats`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/super-admin/hospitals`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/super-admin/admins`, { headers }).then(r => r.json()),
        fetch(`${API_BASE_URL}/api/super-admin/audit-logs?limit=100`, { headers }).then(r => r.json())
      ]);

      setStats(statsRes || {});
      if (Array.isArray(hospRes)) setHospitals(hospRes);
      if (Array.isArray(adminRes)) setAdmins(adminRes);
      if (auditRes?.logs) setAuditLogs(auditRes.logs);
      setProfile(user);
    } catch (err) {
      console.error('[SUPER_ADMIN_LOAD_ERROR]', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('selectedHospitalId');
    router.push('/');
  };

  const handleOnboardHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboardingLoading(true);
    setOnboardMessage('');

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/super-admin/hospitals`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(onboardForm)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to onboard hospital');

      showNotification({
        type: 'success',
        title: 'Hospital Onboarded!',
        message: `Hospital "${data.hospital?.name}" onboarded successfully with PQC cryptographic keys provisioned.`
      });
      setShowOnboardModal(false);
      setOnboardForm({ name: '', hospitalCode: '', address: '', city: '', state: '', phone: '', email: '', description: '' });
      fetchInitialData();
    } catch (err: any) {
      setOnboardMessage(err.message);
      showNotification({
        type: 'error',
        title: 'Onboarding Failed',
        message: err.message
      });
    } finally {
      setOnboardingLoading(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoading(true);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/super-admin/admins`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(adminForm)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create hospital admin');

      showNotification({
        type: 'success',
        title: 'Hospital Administrator Created!',
        message: `Administrator created successfully for ${data.admin?.hospital?.name || 'Hospital'}.`
      });
      setShowAdminModal(false);
      setAdminForm({ email: '', password: '', firstName: '', lastName: '', hospitalId: '' });
      fetchInitialData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Admin Creation Failed',
        message: err.message
      });
    } finally {
      setAdminLoading(false);
    }
  };

  const handleToggleAdminStatus = async (adminId: string, currentActive: boolean) => {
    setTogglingAdminId(adminId);
    // Optimistic UI update so status changes instantaneously
    setAdmins(prev => prev.map(a => {
      if (a.id === adminId) {
        return {
          ...a,
          user: { ...a.user, isActive: !currentActive }
        };
      }
      return a;
    }));

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/api/super-admin/admins/${adminId}/status`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !currentActive })
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to update admin status');
      }
      showNotification({
        type: 'info',
        title: 'Administrator Status Updated',
        message: `Administrator access set to ${!currentActive ? 'ACTIVE' : 'INACTIVE'}.`
      });
      // Re-sync with server state
      await fetchInitialData();
    } catch (err: any) {
      showNotification({
        type: 'error',
        title: 'Status Update Error',
        message: `Error updating administrator status: ${err.message}`
      });
      await fetchInitialData();
    } finally {
      setTogglingAdminId(null);
    }
  };

  const switchToHospitalPortal = (hospitalId: string) => {
    localStorage.setItem('selectedHospitalId', hospitalId);
    router.push('/dashboard/admin');
  };

  const handleRefreshAuditLogs = async (hospitalId?: string) => {
    setAuditLoading(true);
    try {
      const token = localStorage.getItem('token');
      const headers = { 'Authorization': `Bearer ${token}` };
      const targetHospitalId = hospitalId !== undefined ? hospitalId : selectedHospitalForAudit;
      const query = targetHospitalId ? `?hospitalId=${targetHospitalId}&limit=100` : `?limit=100`;
      const res = await fetch(`${API_BASE_URL}/api/super-admin/audit-logs${query}`, { headers });
      const data = await res.json();
      if (data?.logs) {
        if (targetHospitalId) {
          setAuditLogs(prev => {
            const others = prev.filter(l => (l.hospitalId || l.hospital?.id) !== targetHospitalId);
            return [...data.logs, ...others].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          });
        } else {
          setAuditLogs(data.logs);
        }
      }
    } catch (err) {
      console.error('[AUDIT_REFRESH_ERROR]', err);
    } finally {
      setAuditLoading(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-slate-500 font-medium">Loading Network Administration Center...</div>;
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16">

      {/* Top Banner */}
      <div className="bg-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border border-slate-800">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase tracking-wider">
              Network Headquarters
            </span>
            <span className="text-xs text-slate-400">Platform Super Administrator</span>
          </div>
          <h1 className="text-3xl font-black tracking-tight">Super Administrator Control Center</h1>
          <p className="text-slate-400 text-sm max-w-2xl">
            You have central authority over the entire hospital network. Onboard new hospital branches, assign administrators, and monitor activity across all participating hospitals.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowOnboardModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-md transition-all flex items-center gap-2"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Onboard Hospital</span>
          </button>
          <button
            onClick={handleLogout}
            className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center gap-1.5 border border-slate-700"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Network Metrics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Hospitals</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalHospitals ?? 0}</div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">{stats.activeHospitals ?? 0} Active Branches</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Hospital Admins</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalAdmins ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Assigned Directors</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Doctors</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalDoctors ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Across all branches</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Patients</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalPatients ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Unified Patient Accounts</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm col-span-2 lg:col-span-1">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Inter-Transfers</div>
          <div className="text-2xl font-black text-blue-700 mt-1">{stats.totalTransfers ?? 0}</div>
          <div className="text-[11px] text-blue-600 font-semibold mt-0.5">{stats.activeConsents ?? 0} Active Consents</div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 space-x-2 pb-1 text-sm font-semibold">
        <button
          onClick={() => setActiveTab('hospitals')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'hospitals' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Hospitals & Branches ({hospitals.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('admins')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'admins' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Hospital Administrators ({admins.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'audit' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Activity Audit Trail</span>
        </button>
      </div>

      {/* Tab 1: Hospitals & Branches */}
      {activeTab === 'hospitals' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-xl font-black text-slate-900">Enrolled Network Hospitals</h3>
              <p className="text-xs text-slate-500">
                Click &quot;Manage Hospital Portal&quot; on any hospital to inspect its doctors, appointments, and medical reports.
              </p>
            </div>
            <button
              onClick={() => setShowOnboardModal(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Onboard New Hospital</span>
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {hospitals.map(h => (
              <div key={h.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
                <div>
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 font-mono">
                          {h.hospitalCode}
                        </span>
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          Active Branch
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-slate-900 mt-2">{h.name}</h4>
                      <p className="text-xs text-slate-500">{h.address}, {h.city}, {h.state}</p>
                    </div>
                  </div>

                  {/* Stats Grid */}
                  <div className="grid grid-cols-3 gap-2 my-4 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-center">
                    <div>
                      <div className="text-base font-black text-slate-900">{h._count?.doctors ?? 0}</div>
                      <div className="text-[10px] text-slate-500 font-semibold">Doctors</div>
                    </div>
                    <div>
                      <div className="text-base font-black text-slate-900">{h._count?.departments ?? 0}</div>
                      <div className="text-[10px] text-slate-500 font-semibold">Departments</div>
                    </div>
                    <div>
                      <div className="text-base font-black text-slate-900">{h._count?.hospitalPatients ?? 0}</div>
                      <div className="text-[10px] text-slate-500 font-semibold">Registered Patients</div>
                    </div>
                  </div>

                  {/* Assigned Admin */}
                  <div className="text-xs text-slate-600 mb-4 bg-slate-50/60 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-700 block">Assigned Administrator:</span>
                      {h.adminProfiles?.length > 0 ? (
                        <span className="text-slate-900 font-medium font-mono text-[11px]">{h.adminProfiles[0].user?.email}</span>
                      ) : (
                        <span className="text-amber-600 font-medium">None assigned yet</span>
                      )}
                    </div>
                    <span className="text-slate-400 text-[11px]">{h.phone}</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <button
                    onClick={() => switchToHospitalPortal(h.id)}
                    className="w-full text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-4 py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Manage Hospital Portal</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Hospital Administrators */}
      {activeTab === 'admins' && (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-black text-slate-900">Hospital Administrators</h3>
              <p className="text-xs text-slate-500">
                Manage, activate, or deactivate designated administrators for each hospital branch, or view the complete network directory.
              </p>
            </div>
            <button
              onClick={() => {
                if (selectedHospitalForAdmins) {
                  setAdminForm(prev => ({ ...prev, hospitalId: selectedHospitalForAdmins }));
                }
                setShowAdminModal(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer self-start sm:self-auto"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Create Hospital Admin</span>
            </button>
          </div>

          {/* Sub-navigation / View Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit">
            <button
              onClick={() => setAdminViewMode('by_hospital')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                adminViewMode === 'by_hospital'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Select by Hospital</span>
            </button>
            <button
              onClick={() => setAdminViewMode('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                adminViewMode === 'all'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Show All Administrators Across All Hospitals ({admins.length})</span>
            </button>
          </div>

          {/* SECTION 1: SELECT BY HOSPITAL */}
          {adminViewMode === 'by_hospital' && (
            <div className="space-y-6">
              {/* Hospital Selection Box */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-black text-slate-800 uppercase tracking-wider block">
                      Select Hospital to View Designated Administrator:
                    </label>
                    <p className="text-xs text-slate-500">
                      Choose a hospital below to display and manage only its assigned administrator(s).
                    </p>
                  </div>
                  {selectedHospitalForAdmins && (
                    <button
                      onClick={() => setSelectedHospitalForAdmins('')}
                      className="text-xs text-slate-500 hover:text-slate-700 underline cursor-pointer self-start"
                    >
                      Clear Selection
                    </button>
                  )}
                </div>

                {/* Hospital Selection Chips/Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {hospitals.map(h => {
                    const isSelected = selectedHospitalForAdmins === h.id;
                    const count = admins.filter(a => a.hospitalId === h.id || a.hospital?.id === h.id).length;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setSelectedHospitalForAdmins(h.id)}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-400/50 shadow-sm'
                            : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded font-mono ${
                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {h.hospitalCode}
                          </span>
                          <span className={`text-[11px] font-semibold ${
                            count > 0 ? 'text-emerald-700' : 'text-slate-400'
                          }`}>
                            {count} {count === 1 ? 'Admin' : 'Admins'}
                          </span>
                        </div>
                        <div>
                          <div className={`font-bold text-sm ${isSelected ? 'text-blue-950' : 'text-slate-800'}`}>
                            {h.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{h.city}, {h.state}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Dropdown Alternative */}
                <div className="pt-2 border-t border-slate-100 flex items-center gap-3">
                  <span className="text-xs text-slate-500 font-semibold whitespace-nowrap">Or select from dropdown:</span>
                  <select
                    value={selectedHospitalForAdmins}
                    onChange={e => setSelectedHospitalForAdmins(e.target.value)}
                    className="w-full sm:w-80 px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-slate-800 cursor-pointer"
                  >
                    <option value="">-- Choose Hospital to Filter --</option>
                    {hospitals.map(h => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.hospitalCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* State 1A: Prompt when no hospital is selected */}
              {!selectedHospitalForAdmins ? (
                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-3xl p-12 text-center space-y-2">
                  <Building2 className="w-12 h-12 text-slate-400 mx-auto" />
                  <h4 className="text-base font-bold text-slate-800">No Hospital Selected</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Please select a hospital above (e.g. <strong>Sunrise Hospital</strong>) to display its administrator and manage activation status.
                  </p>
                </div>
              ) : (
                /* State 1B: Hospital Selected -> Show only that hospital's administrators */
                <div className="space-y-4">
                  {(() => {
                    const selectedHosp = hospitals.find(h => h.id === selectedHospitalForAdmins);
                    const hospAdmins = admins.filter(a => a.hospitalId === selectedHospitalForAdmins || a.hospital?.id === selectedHospitalForAdmins);

                    return (
                      <>
                        <div className="bg-gradient-to-r from-blue-50 to-slate-50 border border-blue-200 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black">
                              <Building2 className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-extrabold text-slate-900 text-base">{selectedHosp?.name}</h4>
                                <span className="text-xs font-black px-2 py-0.5 rounded bg-blue-200 text-blue-900 font-mono">
                                  {selectedHosp?.hospitalCode}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600">
                                Designated administrators assigned to {selectedHosp?.name}. You can activate or deactivate their account access below.
                              </p>
                            </div>
                          </div>

                          <span className="text-xs font-bold px-3 py-1 rounded-xl bg-white border border-blue-200 text-blue-800 self-start sm:self-auto">
                            {hospAdmins.length} {hospAdmins.length === 1 ? 'Administrator' : 'Administrators'} Assigned
                          </span>
                        </div>

                        {hospAdmins.length === 0 ? (
                          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-sm">
                            <Users className="w-10 h-10 text-slate-300 mx-auto" />
                            <h5 className="font-bold text-slate-800 text-sm">No Administrator Assigned Yet</h5>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                              There is currently no administrator assigned to {selectedHosp?.name}. Click below to appoint one.
                            </p>
                            <button
                              onClick={() => {
                                setAdminForm(prev => ({ ...prev, hospitalId: selectedHospitalForAdmins }));
                                setShowAdminModal(true);
                              }}
                              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                            >
                              <PlusCircle className="h-3.5 w-3.5" />
                              <span>Appoint Admin for {selectedHosp?.name}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                            <table className="w-full text-left text-sm">
                              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                                <tr>
                                  <th className="p-4">Administrator Name & Email</th>
                                  <th className="p-4">Assigned Hospital</th>
                                  <th className="p-4">Hospital Code</th>
                                  <th className="p-4">Status</th>
                                  <th className="p-4 text-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {hospAdmins.map(a => (
                                  <tr key={a.id} className="hover:bg-slate-50/70 transition-colors">
                                    <td className="p-4">
                                      <div className="font-bold text-slate-900">{a.firstName} {a.lastName}</div>
                                      <div className="text-xs text-slate-500 font-mono">{a.user?.email}</div>
                                    </td>
                                    <td className="p-4 font-semibold text-slate-800">{a.hospital?.name || selectedHosp?.name}</td>
                                    <td className="p-4">
                                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-mono">
                                        {a.hospital?.hospitalCode || selectedHosp?.hospitalCode}
                                      </span>
                                    </td>
                                    <td className="p-4">
                                      <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                        a.user?.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                                      }`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${a.user?.isActive ? 'bg-emerald-600' : 'bg-red-600'}`} />
                                        {a.user?.isActive ? 'ACTIVE' : 'DEACTIVATED'}
                                      </span>
                                    </td>
                                    <td className="p-4 text-right">
                                      <button
                                        onClick={() => handleToggleAdminStatus(a.id, a.user?.isActive)}
                                        disabled={togglingAdminId === a.id}
                                        className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${
                                          a.user?.isActive
                                            ? 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'
                                            : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                        } ${togglingAdminId === a.id ? 'opacity-50 cursor-not-allowed' : ''}`}
                                      >
                                        {togglingAdminId === a.id
                                          ? 'Updating...'
                                          : a.user?.isActive ? 'Deactivate' : 'Activate'}
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: SHOW ALL ADMINISTRATORS ACROSS ALL HOSPITALS */}
          {adminViewMode === 'all' && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    All Administrators Across All Hospitals ({admins.length} Total)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Comprehensive network-wide roster. You can review and activate or deactivate any administrator ID below.
                  </p>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-xl bg-white border border-slate-200 text-slate-700 self-start sm:self-auto">
                  {admins.filter(a => a.user?.isActive).length} Active / {admins.filter(a => !a.user?.isActive).length} Deactivated
                </span>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Administrator Name & Email</th>
                      <th className="p-4">Assigned Hospital</th>
                      <th className="p-4">Hospital Code</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {admins.map(a => (
                      <tr key={a.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-4">
                          <div className="font-bold text-slate-900">{a.firstName} {a.lastName}</div>
                          <div className="text-xs text-slate-500 font-mono">{a.user?.email}</div>
                        </td>
                        <td className="p-4 font-semibold text-slate-800">{a.hospital?.name || 'Central Platform'}</td>
                        <td className="p-4">
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-mono">
                            {a.hospital?.hospitalCode || 'GLOBAL'}
                          </span>
                        </td>
                        <td className="p-4">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            a.user?.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${a.user?.isActive ? 'bg-emerald-600' : 'bg-red-600'}`} />
                            {a.user?.isActive ? 'ACTIVE' : 'DEACTIVATED'}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => handleToggleAdminStatus(a.id, a.user?.isActive)}
                            disabled={togglingAdminId === a.id}
                            className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${
                              a.user?.isActive
                                ? 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'
                                : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                            } ${togglingAdminId === a.id ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                            {togglingAdminId === a.id
                              ? 'Updating...'
                              : a.user?.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Activity Audit Logs */}
      {activeTab === 'audit' && (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-black text-slate-900">National Platform Activity Audit</h3>
              <p className="text-xs text-slate-500">
                Live, verified trail of administrative, clinical, and security events across all network hospitals.
              </p>
            </div>
            <button
              onClick={() => handleRefreshAuditLogs()}
              disabled={auditLoading}
              className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-sm transition-all cursor-pointer self-start sm:self-auto border border-slate-700"
            >
              <RotateCw className={`h-3.5 w-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              <span>{auditLoading ? 'Refreshing...' : 'Refresh Logs'}</span>
            </button>
          </div>

          {/* Sub-navigation / View Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit">
            <button
              onClick={() => setAuditViewMode('by_hospital')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                auditViewMode === 'by_hospital'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Track by Hospital Branch</span>
            </button>
            <button
              onClick={() => setAuditViewMode('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                auditViewMode === 'all'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Show All Platform Activity Logs ({auditLogs.length})</span>
            </button>
          </div>

          {/* SECTION 1: TRACK BY HOSPITAL */}
          {auditViewMode === 'by_hospital' && (
            <div className="space-y-6">
              {/* Hospital Selection Box */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-black text-slate-800 uppercase tracking-wider block">
                      Select Hospital to Track Audit Logs:
                    </label>
                    <p className="text-xs text-slate-500">
                      Choose a hospital below to track and review all verified events for that branch.
                    </p>
                  </div>
                  {selectedHospitalForAudit && (
                    <button
                      onClick={() => setSelectedHospitalForAudit('')}
                      className="text-xs text-slate-500 hover:text-slate-700 underline cursor-pointer self-start"
                    >
                      Clear Selection
                    </button>
                  )}
                </div>

                {/* Hospital Selection Chips/Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {hospitals.map(h => {
                    const isSelected = selectedHospitalForAudit === h.id;
                    const count = auditLogs.filter(l => l.hospitalId === h.id || l.hospital?.id === h.id).length;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          setSelectedHospitalForAudit(h.id);
                          handleRefreshAuditLogs(h.id);
                        }}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-400/50 shadow-sm'
                            : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded font-mono ${
                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {h.hospitalCode}
                          </span>
                          <span className={`text-[11px] font-semibold ${
                            count > 0 ? 'text-blue-700' : 'text-slate-400'
                          }`}>
                            {count} {count === 1 ? 'Log' : 'Logs'}
                          </span>
                        </div>
                        <div>
                          <div className={`font-bold text-sm ${isSelected ? 'text-blue-950' : 'text-slate-800'}`}>
                            {h.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{h.city}, {h.state}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Dropdown Alternative */}
                <div className="pt-2 border-t border-slate-100 flex items-center gap-3">
                  <span className="text-xs text-slate-500 font-semibold whitespace-nowrap">Or select from dropdown:</span>
                  <select
                    value={selectedHospitalForAudit}
                    onChange={e => {
                      const val = e.target.value;
                      setSelectedHospitalForAudit(val);
                      if (val) handleRefreshAuditLogs(val);
                    }}
                    className="w-full sm:w-80 px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 text-slate-800 cursor-pointer"
                  >
                    <option value="">-- Choose Hospital to Track Audit Logs --</option>
                    {hospitals.map(h => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.hospitalCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* State 1A: Prompt when no hospital is selected */}
              {!selectedHospitalForAudit ? (
                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-3xl p-12 text-center space-y-2">
                  <ShieldCheck className="w-12 h-12 text-slate-400 mx-auto" />
                  <h4 className="text-base font-bold text-slate-800">No Hospital Selected</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Please select a hospital above (e.g. <strong>City Care Hospital</strong>, <strong>Sunrise Hospital</strong>) to inspect its verified activity audit trail.
                  </p>
                </div>
              ) : (
                /* State 1B: Hospital Selected -> Show only that hospital's audit logs */
                <div className="space-y-4">
                  {(() => {
                    const selectedHosp = hospitals.find(h => h.id === selectedHospitalForAudit);
                    const hospLogs = auditLogs.filter(l => l.hospitalId === selectedHospitalForAudit || l.hospital?.id === selectedHospitalForAudit);

                    return (
                      <>
                        <div className="bg-gradient-to-r from-blue-50 to-slate-50 border border-blue-200 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black">
                              <Building2 className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-extrabold text-slate-900 text-base">{selectedHosp?.name}</h4>
                                <span className="text-xs font-black px-2 py-0.5 rounded bg-blue-200 text-blue-900 font-mono">
                                  {selectedHosp?.hospitalCode}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600">
                                Activity audit logs exclusively recorded for {selectedHosp?.name}.
                              </p>
                            </div>
                          </div>

                          <span className="text-xs font-bold px-3 py-1 rounded-xl bg-white border border-blue-200 text-blue-800 self-start sm:self-auto">
                            {hospLogs.length} {hospLogs.length === 1 ? 'Event' : 'Events'} Logged
                          </span>
                        </div>

                        {hospLogs.length === 0 ? (
                          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-sm">
                            <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto" />
                            <h5 className="font-bold text-slate-800 text-sm">No Activity Logs Found</h5>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                              No events have been logged for {selectedHosp?.name} yet. Future actions will appear here in real time.
                            </p>
                          </div>
                        ) : (
                          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                            <table className="w-full text-left text-sm">
                              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                                <tr>
                                  <th className="p-4">Timestamp</th>
                                  <th className="p-4">Hospital Branch</th>
                                  <th className="p-4">Action</th>
                                  <th className="p-4">User Role</th>
                                  <th className="p-4">Account</th>
                                  <th className="p-4">Result</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-xs">
                                {hospLogs.map(log => (
                                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                                    <td className="p-4 text-slate-500 font-mono">{new Date(log.timestamp).toLocaleString()}</td>
                                    <td className="p-4 font-semibold text-slate-800">{log.hospital?.name || selectedHosp?.name}</td>
                                    <td className="p-4 font-mono font-bold text-blue-700">
                                      <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-100">
                                        {log.action}
                                      </span>
                                    </td>
                                    <td className="p-4 font-semibold text-slate-700">{log.role}</td>
                                    <td className="p-4 text-slate-600 font-mono text-[11px]">{log.user?.email || log.userId}</td>
                                    <td className="p-4">
                                      <span className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                                        log.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                                      }`}>
                                        {log.success ? 'SUCCESS' : 'FAILED'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: SHOW ALL PLATFORM ACTIVITY LOGS */}
          {auditViewMode === 'all' && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    All Platform Activity Logs ({auditLogs.length} Events Total)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Comprehensive chronological audit trail across all participating hospital branches and national platform central.
                  </p>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-xl bg-white border border-slate-200 text-slate-700 self-start sm:self-auto">
                  {auditLogs.filter(l => l.success).length} Success / {auditLogs.filter(l => !l.success).length} Failed
                </span>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Timestamp</th>
                      <th className="p-4">Hospital Branch</th>
                      <th className="p-4">Action</th>
                      <th className="p-4">User Role</th>
                      <th className="p-4">Account</th>
                      <th className="p-4">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {auditLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-4 text-slate-500 font-mono">{new Date(log.timestamp).toLocaleString()}</td>
                        <td className="p-4 font-semibold text-slate-800">{log.hospital?.name || 'Platform Central'}</td>
                        <td className="p-4 font-mono font-bold text-blue-700">
                          <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-100">
                            {log.action}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-slate-700">{log.role}</td>
                        <td className="p-4 text-slate-600 font-mono text-[11px]">{log.user?.email || log.userId}</td>
                        <td className="p-4">
                          <span className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                            log.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                          }`}>
                            {log.success ? 'SUCCESS' : 'FAILED'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Onboard New Hospital */}
      {showOnboardModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center mb-1">
              <h3 className="text-xl font-black text-slate-900">Onboard New Hospital</h3>
              <button onClick={() => setShowOnboardModal(false)} className="text-slate-400 hover:text-slate-600 font-bold text-lg">✕</button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Enter the hospital details. The platform will automatically register the hospital and configure its workspace.
            </p>

            {onboardMessage && (
              <div className="bg-red-50 text-red-700 p-3 rounded-xl mb-4 text-xs font-semibold border border-red-200">
                {onboardMessage}
              </div>
            )}

            <form onSubmit={handleOnboardHospital} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hospital Name *</label>
                <input
                  type="text"
                  required
                  value={onboardForm.name}
                  onChange={e => setOnboardForm({ ...onboardForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  placeholder="e.g. Fortis Healthcare Center"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hospital Code * (e.g. FHC-005)</label>
                  <input
                    type="text"
                    required
                    value={onboardForm.hospitalCode}
                    onChange={e => setOnboardForm({ ...onboardForm, hospitalCode: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono uppercase"
                    placeholder="FHC-005"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Emergency Phone *</label>
                  <input
                    type="tel"
                    required
                    value={onboardForm.phone}
                    onChange={e => setOnboardForm({ ...onboardForm, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    placeholder="+91-11-2345-6789"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={onboardForm.city}
                    onChange={e => setOnboardForm({ ...onboardForm, city: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    placeholder="New Delhi"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={onboardForm.state}
                    onChange={e => setOnboardForm({ ...onboardForm, state: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    placeholder="Delhi"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Official Contact Email *</label>
                <input
                  type="email"
                  required
                  value={onboardForm.email}
                  onChange={e => setOnboardForm({ ...onboardForm, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  placeholder="contact@fortis.org"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Street Address *</label>
                <input
                  type="text"
                  required
                  value={onboardForm.address}
                  onChange={e => setOnboardForm({ ...onboardForm, address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  placeholder="Sector 62, Phase 8"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowOnboardModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={onboardingLoading}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50 cursor-pointer shadow-md shadow-blue-600/20"
                >
                  {onboardingLoading ? 'Registering...' : 'Register Hospital'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Hospital Admin */}
      {showAdminModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center mb-1">
              <h3 className="text-xl font-black text-slate-900">Create Hospital Administrator</h3>
              <button onClick={() => setShowAdminModal(false)} className="text-slate-400 hover:text-slate-600 font-bold text-lg">✕</button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Create an administrator account assigned to oversee a specific hospital branch.
            </p>

            <form onSubmit={handleCreateAdmin} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Hospital *</label>
                <select
                  required
                  value={adminForm.hospitalId}
                  onChange={e => {
                    const hospId = e.target.value;
                    const targetHosp = hospitals.find(h => h.id === hospId);
                    const domain = getHospitalDomain(targetHosp);
                    setAdminForm(prev => ({
                      ...prev,
                      hospitalId: hospId,
                      email: hospId ? `admin@${domain}` : prev.email
                    }));
                  }}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-slate-50 font-medium cursor-pointer"
                >
                  <option value="">Select Hospital Branch...</option>
                  {hospitals.map(h => (
                    <option key={h.id} value={h.id}>{h.name} ({h.hospitalCode})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={adminForm.firstName}
                    onChange={e => setAdminForm({ ...adminForm, firstName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    placeholder="Rajesh"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={adminForm.lastName}
                    onChange={e => setAdminForm({ ...adminForm, lastName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                    placeholder="Khanna"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block font-bold text-slate-700">Official Administrator Email *</label>
                  {adminForm.hospitalId && (
                    <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                      admin@{getHospitalDomain(hospitals.find(h => h.id === adminForm.hospitalId))}
                    </span>
                  )}
                </div>
                <input
                  type="email"
                  required
                  value={adminForm.email}
                  onChange={e => setAdminForm({ ...adminForm, email: e.target.value.toLowerCase().trim() })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-xs"
                  placeholder="admin@hospital.org"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Initial Password * (Min 8 characters)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={adminForm.password}
                  onChange={e => setAdminForm({ ...adminForm, password: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  placeholder="Password123!"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdminModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adminLoading}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50 cursor-pointer shadow-md shadow-blue-600/20"
                >
                  {adminLoading ? 'Creating...' : 'Create Administrator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
