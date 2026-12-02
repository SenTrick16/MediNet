const fs = require('fs');


const doctorContent = `"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, Calendar, Clock, FileText, CheckCircle, XCircle, Edit, Save, Send } from 'lucide-react';

export default function DoctorDashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'appointments' | 'consultation'>('appointments');
  const [selectedAppt, setSelectedAppt] = useState<any>(null);

  // Form State
  const [reportForm, setReportForm] = useState({
    symptoms: '', clinicalObservations: '', primaryDiagnosis: '', treatment: '', notes: ''
  });

  const router = useRouter();

  useEffect(() => {
    fetchData();
  }, [router]);

  const fetchData = async () => {
    const token = localStorage.getItem('token');
    if (!token) { router.push('/login'); return; }
    const headers = { 'Authorization': \`Bearer \${token}\` };
    
    Promise.all([
      fetch('http://localhost:4000/api/doctors/me/appointments', { headers }).then(r => r.json()),
    ]).then(([appts]) => {
      appts.forEach((a: any) => {
        if (a.patient?.encryptedFullName) {
          try { a.patient.name = atob(a.patient.encryptedFullName); } catch(e) {}
        }
      });
      setAppointments(appts);
      if (appts.length > 0 && appts[0].doctor) setProfile(appts[0].doctor);
    }).catch(console.error);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/');
  };

  const updateApptStatus = async (id: string, status: string) => {
    const token = localStorage.getItem('token');
    await fetch(\`http://localhost:4000/api/doctors/me/appointments/\${id}/status\`, {
      method: 'PUT',
      headers: { 'Authorization': \`Bearer \${token}\`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    fetchData();
  };

  const openConsultation = async (apt: any) => {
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
      ? \`http://localhost:4000/api/reports/\${selectedAppt.report.id}\`
      : 'http://localhost:4000/api/reports/draft';
      
    const method = selectedAppt.report ? 'PUT' : 'POST';
    const payload = selectedAppt.report 
      ? { ...reportForm, submit }
      : { appointmentId: selectedAppt.id };

    try {
      if (!selectedAppt.report) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Authorization': \`Bearer \${token}\`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const draft = await res.json();
        await fetch(\`http://localhost:4000/api/reports/\${draft.id}\`, {
          method: 'PUT',
          headers: { 'Authorization': \`Bearer \${token}\`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...reportForm, submit })
        });
      } else {
        await fetch(endpoint, {
          method: 'PUT',
          headers: { 'Authorization': \`Bearer \${token}\`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }
      
      alert(submit ? 'Report submitted for Admin Review!' : 'Draft saved.');
      setActiveTab('appointments');
      fetchData();
    } catch (e) {
      console.error(e);
      alert('Error saving report.');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <div className="flex justify-between items-center bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Doctor Portal</h1>
          {profile && <p className="text-slate-500 mt-2">Dr. {profile.firstName} {profile.lastName}</p>}
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 text-slate-600 hover:text-red-600 transition-colors">
          <LogOut className="h-5 w-5" /> Logout
        </button>
      </div>

      {activeTab === 'appointments' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
            <h2 className="text-lg font-bold text-slate-800">Your Appointments</h2>
          </div>
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-600 text-sm">
              <tr>
                <th className="p-4 border-b">Time</th>
                <th className="p-4 border-b">Patient</th>
                <th className="p-4 border-b">Reason</th>
                <th className="p-4 border-b">Status / Report</th>
                <th className="p-4 border-b">Actions</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map(apt => (
                <tr key={apt.id} className="border-b last:border-0 hover:bg-slate-50">
                  <td className="p-4 whitespace-nowrap text-slate-900 font-medium">{new Date(apt.scheduledAt).toLocaleString([], { dateStyle:'short', timeStyle:'short' })}</td>
                  <td className="p-4 text-slate-700">{apt.patient?.name || apt.patient?.user?.email}</td>
                  <td className="p-4 text-slate-600 text-sm">{apt.reasonForVisit}</td>
                  <td className="p-4">
                    <div className="flex flex-col gap-1 items-start">
                      <span className={\`px-2 py-1 text-xs font-bold rounded-full \${apt.status==='PENDING'?'bg-yellow-100 text-yellow-800':apt.status==='COMPLETED'?'bg-emerald-100 text-emerald-800':'bg-blue-100 text-blue-800'}\`}>
                        {apt.status}
                      </span>
                      {apt.report && (
                        <span className={\`px-2 py-1 text-[10px] font-bold rounded-full \${apt.report.status==='DRAFT'?'bg-slate-200 text-slate-700':apt.report.status==='CORRECTION_REQUESTED'?'bg-orange-100 text-orange-800':apt.report.status==='APPROVED'?'bg-emerald-100 text-emerald-800':'bg-blue-100 text-blue-800'}\`}>
                          RPT: {apt.report.status} (v{apt.report.version})
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-4 flex gap-2">
                    {apt.status === 'PENDING' && (
                      <>
                        <button onClick={() => updateApptStatus(apt.id, 'CONFIRMED')} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg"><CheckCircle className="h-5 w-5"/></button>
                        <button onClick={() => updateApptStatus(apt.id, 'REJECTED')} className="p-2 text-red-600 hover:bg-red-50 rounded-lg"><XCircle className="h-5 w-5"/></button>
                      </>
                    )}
                    {apt.status === 'CONFIRMED' && (
                      <button onClick={() => openConsultation(apt)} className="px-3 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700">Start Consult</button>
                    )}
                    {apt.status === 'COMPLETED' && apt.report?.status !== 'APPROVED' && apt.report?.status !== 'PENDING_ADMIN_REVIEW' && (
                      <button onClick={() => openConsultation(apt)} className="px-3 py-1.5 border border-blue-600 text-blue-600 text-sm font-medium rounded-lg hover:bg-blue-50">Edit Report</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'consultation' && selectedAppt && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
            <h2 className="text-xl font-bold text-slate-800">Medical Consultation Report</h2>
            <button onClick={() => setActiveTab('appointments')} className="text-slate-500 hover:text-slate-800 text-sm font-medium">Cancel / Back</button>
          </div>
          
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              {selectedAppt.report?.status === 'CORRECTION_REQUESTED' && (
                <div className="bg-orange-50 border border-orange-200 p-4 rounded-lg">
                  <h3 className="text-orange-800 font-bold text-sm">Admin requested corrections:</h3>
                  <p className="text-orange-700 mt-1">{selectedAppt.report.correctionComment}</p>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Patient Symptoms</label>
                <textarea rows={3} value={reportForm.symptoms} onChange={e => setReportForm({...reportForm, symptoms: e.target.value})} className="w-full border border-slate-300 rounded-lg p-3"></textarea>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Clinical Observations</label>
                <textarea rows={3} value={reportForm.clinicalObservations} onChange={e => setReportForm({...reportForm, clinicalObservations: e.target.value})} className="w-full border border-slate-300 rounded-lg p-3"></textarea>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Primary Diagnosis</label>
                <input type="text" value={reportForm.primaryDiagnosis} onChange={e => setReportForm({...reportForm, primaryDiagnosis: e.target.value})} className="w-full border border-slate-300 rounded-lg p-3" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Treatment / Prescription</label>
                <textarea rows={3} value={reportForm.treatment} onChange={e => setReportForm({...reportForm, treatment: e.target.value})} className="w-full border border-slate-300 rounded-lg p-3"></textarea>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Additional Notes</label>
                <textarea rows={2} value={reportForm.notes} onChange={e => setReportForm({...reportForm, notes: e.target.value})} className="w-full border border-slate-300 rounded-lg p-3"></textarea>
              </div>
            </div>
          </div>
          
          <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
            <button onClick={() => saveReport(false)} className="flex items-center gap-2 px-4 py-2 border border-slate-300 bg-white text-slate-700 font-medium rounded-lg hover:bg-slate-50">
              <Save className="h-4 w-4"/> Save Draft
            </button>
            <button onClick={() => saveReport(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700">
              <Send className="h-4 w-4"/> Submit for PQC Signature
            </button>
          </div>
        </div>
      )}
    </div>
  );
}`;
fs.writeFileSync('apps/web/src/app/dashboard/doctor/page.tsx', doctorContent);

const adminContent = `"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, Activity, FileText, AlertTriangle, ShieldCheck, CheckCircle, XCircle, RotateCcw, AlertOctagon } from 'lucide-react';

export default function AdminDashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [correctionComment, setCorrectionComment] = useState('');
  
  const router = useRouter();

  useEffect(() => {
    fetchData();
  }, [router]);

  const fetchData = async () => {
    const token = localStorage.getItem('token');
    if (!token) { router.push('/login'); return; }
    const headers = { 'Authorization': \`Bearer \${token}\` };

    Promise.all([
      fetch('http://localhost:4000/api/admin/me', { headers }).then(r => r.json()),
      fetch('http://localhost:4000/api/admin/reports/pending', { headers }).then(r => r.json()),
      fetch('http://localhost:4000/api/admin/stats', { headers }).then(r => r.json())
    ]).then(([prof, reps, st]) => {
      setProfile(prof);
      setReports(reps);
      setStats(st);
    }).catch(console.error);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/');
  };

  const handleSign = async (id: string) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(\`http://localhost:4000/api/reports/\${id}/sign\`, {
        method: 'POST',
        headers: { 'Authorization': \`Bearer \${token}\` }
      });
      if (res.ok) {
        alert('Report Approved & Signed with ML-DSA Post-Quantum Cryptography!');
        fetchData();
      } else {
        alert('Failed to sign report.');
      }
    } catch(e) { console.error(e); }
  };

  const handleCorrection = async () => {
    if (!selectedReportId || !correctionComment) return;
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(\`http://localhost:4000/api/reports/\${selectedReportId}/correction\`, {
        method: 'POST',
        headers: { 'Authorization': \`Bearer \${token}\`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: correctionComment })
      });
      if (res.ok) {
        alert('Correction requested. Sent back to doctor.');
        setSelectedReportId(null);
        setCorrectionComment('');
        fetchData();
      }
    } catch(e) { console.error(e); }
  };

  const handleTamperDemo = async (id: string) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(\`http://localhost:4000/api/reports/\${id}/tamper\`, {
        method: 'POST',
        headers: { 'Authorization': \`Bearer \${token}\` }
      });
      if (res.ok) {
        alert('SECURITY ALERT: The report data in the database has been secretly tampered with! Try verifying it now on the Patient or Public portal to see the Post-Quantum signature fail.');
      }
    } catch(e) { console.error(e); }
  };

  if (!profile) return <div className="text-center mt-20 text-slate-500">Loading admin portal...</div>;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <div className="flex justify-between items-center bg-slate-900 p-6 rounded-xl shadow-lg border border-slate-800 text-white">
        <div>
          <h1 className="text-3xl font-bold">Hospital Administration</h1>
          <p className="text-slate-400 mt-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> PQC Key Manager Active (ML-KEM & ML-DSA)
          </p>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 text-slate-300 hover:text-white transition-colors">
          <LogOut className="h-5 w-5" /> Logout
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <p className="text-slate-500 text-sm font-medium">Total Patients</p>
          <p className="text-3xl font-bold text-slate-900 mt-1">{stats.totalPatients || 0}</p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <p className="text-slate-500 text-sm font-medium">Total Doctors</p>
          <p className="text-3xl font-bold text-slate-900 mt-1">{stats.totalDoctors || 0}</p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <p className="text-slate-500 text-sm font-medium">Pending Approvals</p>
          <p className="text-3xl font-bold text-orange-600 mt-1">{stats.pendingReports || 0}</p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <p className="text-slate-500 text-sm font-medium">Approved Reports</p>
          <p className="text-3xl font-bold text-emerald-600 mt-1">{stats.approvedReports || 0}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <FileText className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-800">Review Queue (Pending Signature)</h2>
        </div>
        <div className="p-6">
          {reports.length === 0 ? (
            <p className="text-slate-500 text-center py-8">No reports awaiting review.</p>
          ) : (
            <div className="space-y-6">
              {reports.map(report => (
                <div key={report.id} className="border border-slate-200 rounded-lg p-5">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="font-bold text-lg text-slate-900">Report #{report.id.substring(0,8)} (v{report.version})</h3>
                      <p className="text-slate-600 mt-1">Doctor: Dr. {report.doctor?.firstName} {report.doctor?.lastName}</p>
                      <p className="text-slate-600">Patient ID: {report.appointment?.patientId?.substring(0,8)}</p>
                    </div>
                    <span className="px-3 py-1 bg-orange-100 text-orange-800 font-bold rounded-full text-xs">
                      AWAITING PQC SIGNATURE
                    </span>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-lg mb-4 text-sm text-slate-700 grid grid-cols-2 gap-4">
                    <div><span className="font-bold">Symptoms:</span> {report.symptoms}</div>
                    <div><span className="font-bold">Observations:</span> {report.clinicalObservations}</div>
                    <div><span className="font-bold">Diagnosis:</span> {report.primaryDiagnosis}</div>
                    <div><span className="font-bold">Treatment:</span> {report.treatment}</div>
                  </div>

                  <div className="flex gap-3 pt-4 border-t border-slate-100">
                    <button onClick={() => handleSign(report.id)} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700">
                      <ShieldCheck className="h-4 w-4" /> Approve & Sign
                    </button>
                    <button onClick={() => setSelectedReportId(report.id)} className="flex items-center gap-2 px-4 py-2 border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50">
                      <RotateCcw className="h-4 w-4" /> Request Correction
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-slate-50 rounded-xl border border-slate-200 p-6">
        <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><AlertOctagon className="h-5 w-5 text-red-500" /> Security Demonstration Tools</h2>
        <p className="text-slate-600 mb-4">Use these tools to manually tamper with already-approved documents to demonstrate the integrity failure of the Post-Quantum Cryptography verification process.</p>
        <button onClick={() => {
          const id = prompt('Enter the ID of an Approved Report to tamper with (e.g. from the patient portal):');
          if (id) handleTamperDemo(id);
        }} className="px-4 py-2 bg-red-100 text-red-700 font-bold rounded-lg hover:bg-red-200 border border-red-300 transition-colors">
          Simulate Tampering Attack
        </button>
      </div>

      {selectedReportId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-xl font-bold text-slate-900 mb-4">Request Correction</h3>
            <textarea 
              rows={4}
              placeholder="What needs to be fixed before you sign this document?"
              className="w-full border border-slate-300 rounded-lg p-3 mb-4"
              value={correctionComment}
              onChange={e => setCorrectionComment(e.target.value)}
            />
            <div className="flex justify-end gap-3">
              <button onClick={() => setSelectedReportId(null)} className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg">Cancel</button>
              <button onClick={handleCorrection} className="px-4 py-2 bg-orange-600 text-white font-medium hover:bg-orange-700 rounded-lg">Send back to Doctor</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}`;
fs.writeFileSync('apps/web/src/app/dashboard/admin/page.tsx', adminContent);

console.log('Fixed Doctor and Admin pages');
