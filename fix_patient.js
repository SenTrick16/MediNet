const fs = require('fs');

const patientContent = `"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Calendar, Lock, LogOut, User, Activity, Search, PlusCircle, CheckCircle, Clock } from 'lucide-react';

export default function PatientDashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  
  const [activeTab, setActiveTab] = useState<'dashboard' | 'book' | 'history' | 'reports'>('dashboard');
  
  const [selectedDoctor, setSelectedDoctor] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [reason, setReason] = useState('');

  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }

    const headers = { 'Authorization': \`Bearer \${token}\` };

    Promise.all([
      fetch('http://localhost:4000/api/patients/me', { headers }).then(r => r.json()),
      fetch('http://localhost:4000/api/patients/me/reports', { headers }).then(r => r.json()),
      fetch('http://localhost:4000/api/patients/me/appointments', { headers }).then(r => r.json()),
      fetch('http://localhost:4000/api/doctors', { headers }).then(r => r.json())
    ]).then(([prof, rep, appts, docs]) => {
      if (prof.encryptedFullName) {
        try { prof.name = atob(prof.encryptedFullName); } catch(e) {}
      }
      setProfile(prof);
      setReports(rep);
      setAppointments(appts);
      setDoctors(docs);
    }).catch(console.error);
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/');
  };

  const handleBook = async (e: any) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    try {
      const res = await fetch('http://localhost:4000/api/patients/me/appointments', {
        method: 'POST',
        headers: { 'Authorization': \`Bearer \${token}\`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ doctorId: selectedDoctor, scheduledAt: selectedDate, reasonForVisit: reason })
      });
      if (res.ok) {
        alert('Appointment requested successfully!');
        const newAppt = await res.json();
        setAppointments([newAppt, ...appointments]);
        setActiveTab('history');
      } else {
        alert('Failed to book appointment');
      }
    } catch(err) {
      console.error(err);
    }
  };

  if (!profile) return <div className="text-center mt-20 text-slate-500">Loading your secure profile...</div>;

  const upcomingAppts = appointments.filter(a => new Date(a.scheduledAt) > new Date() && a.status !== 'CANCELLED' && a.status !== 'REJECTED');
  const pastAppts = appointments.filter(a => new Date(a.scheduledAt) <= new Date() || a.status === 'COMPLETED');

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <div className="flex justify-between items-center bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Patient Portal</h1>
          <p className="text-slate-500 flex items-center gap-2 mt-2">
            <User className="h-4 w-4" /> Welcome, {profile.name || profile.user?.email}
            <span className="text-gray-300">|</span>
            <Lock className="h-4 w-4 text-emerald-500" /> Protected by PQC
          </p>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 text-slate-600 hover:text-red-600 transition-colors">
          <LogOut className="h-5 w-5" /> Logout
        </button>
      </div>

      <div className="flex gap-4 border-b border-slate-200">
        <button onClick={() => setActiveTab('dashboard')} className={\`pb-3 px-2 font-medium \${activeTab === 'dashboard' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-500'}\`}>Dashboard</button>
        <button onClick={() => setActiveTab('book')} className={\`pb-3 px-2 font-medium \${activeTab === 'book' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-500'}\`}>Book Appointment</button>
        <button onClick={() => setActiveTab('history')} className={\`pb-3 px-2 font-medium \${activeTab === 'history' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-500'}\`}>My Appointments</button>
        <button onClick={() => setActiveTab('reports')} className={\`pb-3 px-2 font-medium \${activeTab === 'reports' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-500'}\`}>My Reports</button>
      </div>

      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-slate-500 font-medium flex items-center gap-2"><Calendar className="h-5 w-5 text-blue-500"/> Upcoming</h3>
            <p className="text-3xl font-bold text-slate-900 mt-2">{upcomingAppts.length}</p>
            <p className="text-sm text-slate-500 mt-1">Scheduled appointments</p>
          </div>
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-slate-500 font-medium flex items-center gap-2"><CheckCircle className="h-5 w-5 text-emerald-500"/> Completed</h3>
            <p className="text-3xl font-bold text-slate-900 mt-2">{pastAppts.length}</p>
            <p className="text-sm text-slate-500 mt-1">Past consultations</p>
          </div>
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-slate-500 font-medium flex items-center gap-2"><FileText className="h-5 w-5 text-purple-500"/> Reports</h3>
            <p className="text-3xl font-bold text-slate-900 mt-2">{reports.length}</p>
            <p className="text-sm text-slate-500 mt-1">Approved medical records</p>
          </div>
        </div>
      )}

      {activeTab === 'book' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <h2 className="text-xl font-bold mb-4">Find a Doctor & Book</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h3 className="font-medium text-slate-700 mb-4">Available Specialists</h3>
              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                {doctors.map(doc => (
                  <div key={doc.id} className={\`p-4 border rounded-lg cursor-pointer transition-colors \${selectedDoctor === doc.id ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}\`} onClick={() => setSelectedDoctor(doc.id)}>
                    <p className="font-bold text-slate-900">Dr. {doc.firstName} {doc.lastName}</p>
                    <p className="text-sm text-slate-600">{doc.department?.name || 'General'}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <form onSubmit={handleBook} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Selected Doctor</label>
                  <input type="text" disabled className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-700" value={doctors.find(d => d.id === selectedDoctor) ? \`Dr. \${doctors.find(d => d.id === selectedDoctor).firstName} \${doctors.find(d => d.id === selectedDoctor).lastName}\` : 'Please select a doctor from the list'} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Date & Time</label>
                  <input type="datetime-local" required value={selectedDate} onChange={e => setSelectedDate(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2.5" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Reason for Visit</label>
                  <select required value={reason} onChange={e => setReason(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2.5">
                    <option value="">Select a reason</option>
                    <option>General consultation</option>
                    <option>Follow-up consultation</option>
                    <option>Chest pain</option>
                    <option>Fever</option>
                    <option>Skin problem</option>
                    <option>Routine check-up</option>
                  </select>
                </div>
                <button disabled={!selectedDoctor || !selectedDate || !reason} className="w-full bg-blue-600 text-white font-medium py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50">Confirm Appointment</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-600 text-sm">
              <tr>
                <th className="p-4 border-b">Date</th>
                <th className="p-4 border-b">Doctor</th>
                <th className="p-4 border-b">Department</th>
                <th className="p-4 border-b">Reason</th>
                <th className="p-4 border-b">Status</th>
              </tr>
            </thead>
            <tbody>
              {appointments.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-center text-slate-500">No appointments found.</td></tr>
              ) : appointments.map(apt => (
                <tr key={apt.id} className="border-b last:border-0 hover:bg-slate-50">
                  <td className="p-4 text-slate-900">{new Date(apt.scheduledAt).toLocaleString()}</td>
                  <td className="p-4 font-medium">Dr. {apt.doctor?.firstName} {apt.doctor?.lastName}</td>
                  <td className="p-4 text-slate-600">{apt.doctor?.department?.name || 'General'}</td>
                  <td className="p-4 text-slate-600">{apt.reasonForVisit}</td>
                  <td className="p-4">
                    <span className={\`px-2 py-1 text-xs font-bold rounded-full \${apt.status==='PENDING'?'bg-yellow-100 text-yellow-800':apt.status==='COMPLETED'?'bg-emerald-100 text-emerald-800':apt.status==='CONFIRMED'?'bg-blue-100 text-blue-800':'bg-red-100 text-red-800'}\`}>
                      {apt.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          {reports.length === 0 ? (
            <p className="text-slate-500 text-center py-8">No approved medical reports available yet.</p>
          ) : (
            <div className="space-y-4">
              {reports.map((report) => (
                <div key={report.id} className="border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-blue-300 transition-colors">
                  <div>
                    <h3 className="font-bold text-lg text-slate-900">Report #{report.id.substring(0, 8)}</h3>
                    <p className="text-sm text-slate-600 mt-1">Consultation with Dr. {report.doctor?.firstName} {report.doctor?.lastName}</p>
                    <div className="flex gap-2 mt-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-md">
                        <Lock className="h-3 w-3" /> PQC Signed ({report.signature?.algorithm})
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-100 text-blue-800 text-xs font-bold rounded-md">
                        Version {report.version}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <button 
                      onClick={() => router.push('/verify')}
                      className="px-4 py-2 border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50"
                    >
                      Verify Authenticity
                    </button>
                    <button 
                      onClick={async () => {
                        try {
                          const token = localStorage.getItem('token');
                          const res = await fetch(\`http://localhost:4000/api/reports/\${report.id}/download\`, {
                            headers: { 'Authorization': \`Bearer \${token}\` }
                          });
                          const data = await res.json();
                          if (res.ok && data.documentBase64) {
                            const link = document.createElement('a');
                            link.href = \`data:application/pdf;base64,\${data.documentBase64}\`;
                            link.download = \`Medical_Report_\${report.id.substring(0,8)}.pdf\`;
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                          } else {
                            alert('Report PDF not found.');
                          }
                        } catch (e) {
                          alert('Failed to download.');
                        }
                      }}
                      className="px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700"
                    >
                      Download PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}`;

fs.writeFileSync('apps/web/src/app/dashboard/patient/page.tsx', patientContent);
console.log('Patient written');
