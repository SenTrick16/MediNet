"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  ArrowRight,
  UserCheck,
  Stethoscope,
  Hospital,
  ShieldCheck,
  MapPin,
  Phone
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';

export default function Home() {
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/auth/hospitals`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setHospitals(data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col items-center space-y-20 w-full max-w-6xl mx-auto py-4 overflow-x-hidden">

      {/* Hero Section */}
      <section className="flex flex-col lg:flex-row items-center justify-between w-full gap-12 pt-4 overflow-hidden">
        <div className="text-left space-y-6 flex-1">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-bold text-xs tracking-wide">
            <Building2 className="h-4 w-4 text-blue-600" />
            <span>Integrated Multi-Hospital Network</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 leading-tight">
            Unified Healthcare. <br />
            <span className="text-blue-600">Connected Hospitals.</span>
          </h1>

          <p className="text-lg text-slate-600 max-w-xl leading-relaxed">
            Welcome to the National Hospital Network. A single platform that connects patients,
            top doctors, and partner hospitals. Manage appointments, access your medical history,
            and transfer records seamlessly across hospitals.
          </p>

          <div className="flex flex-wrap gap-4 pt-2">
            <Link
              href="/login"
              className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3.5 rounded-xl font-bold shadow-lg shadow-blue-500/20 transition-all text-base flex items-center gap-2"
            >
              <span>Access Portal</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/register"
              className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-6 py-3.5 rounded-xl font-bold transition-all text-base flex items-center gap-2"
            >
              <span>New Patient Registration</span>
            </Link>
          </div>
        </div>

        {/* Pumping Heart Animation Box (Seamless background matching the page) */}
        <div className="flex-1 w-full max-w-md lg:max-w-lg flex items-center justify-center p-4 relative overflow-hidden">
          {/* Subtle cardiac shockwave ripples blending seamlessly with the page */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
            <div className="w-52 h-52 rounded-full border border-rose-300/40 animate-cardiac-ripple"></div>
            <div className="w-64 h-64 rounded-full border border-rose-200/25 animate-cardiac-ripple" style={{ animationDelay: '0.2s' }}></div>
          </div>

          {/* Anatomical Pumping Heart */}
          <svg viewBox="0 0 360 360" className="w-72 h-72 sm:w-84 sm:h-84 drop-shadow-[0_15px_30px_rgba(225,29,72,0.18)] relative z-10">
            <defs>
              {/* Muscle 3D Gradient */}
              <linearGradient id="heartMuscle" x1="20%" y1="10%" x2="80%" y2="90%">
                <stop offset="0%" stopColor="#fb7185" />
                <stop offset="35%" stopColor="#e11d48" />
                <stop offset="70%" stopColor="#be123c" />
                <stop offset="100%" stopColor="#881337" />
              </linearGradient>

              {/* Aorta Arch Gradient */}
              <linearGradient id="aortaRed" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f43f5e" />
                <stop offset="50%" stopColor="#be123c" />
                <stop offset="100%" stopColor="#881337" />
              </linearGradient>

              {/* Vena Cava / Pulmonary Blue Gradient */}
              <linearGradient id="veinBlue" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="60%" stopColor="#0284c7" />
                <stop offset="100%" stopColor="#1e3a8a" />
              </linearGradient>

              {/* Specular Highlight Gloss */}
              <linearGradient id="specularGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Realistic Pumping Heart Group */}
            <g className="animate-pumping-heart">
              {/* Superior Vena Cava */}
              <path
                d="M 125 55 C 122 80, 125 105, 132 125 L 152 120 C 146 100, 144 80, 144 55 Z"
                fill="url(#veinBlue)"
                stroke="#0284c7"
                strokeWidth="1.5"
              />

              {/* Aorta Arch & Branches */}
              <g className="animate-aorta">
                <path d="M 174 52 L 170 24 L 180 24 L 182 50 Z" fill="url(#aortaRed)" stroke="#f43f5e" strokeWidth="1" />
                <path d="M 194 45 L 194 20 L 204 20 L 202 45 Z" fill="url(#aortaRed)" stroke="#f43f5e" strokeWidth="1" />
                <path d="M 214 48 L 220 22 L 230 24 L 224 54 Z" fill="url(#aortaRed)" stroke="#f43f5e" strokeWidth="1" />
                <path
                  d="M 155 110 C 152 65, 175 42, 210 42 C 242 42, 258 68, 258 102 C 258 116, 252 130, 246 142 L 224 134 C 230 122, 234 112, 234 98 C 234 78, 224 64, 206 64 C 182 64, 174 84, 174 110 Z"
                  fill="url(#aortaRed)"
                  stroke="#f43f5e"
                  strokeWidth="1.5"
                />
              </g>

              {/* Pulmonary Trunk */}
              <path
                d="M 160 115 C 160 92, 178 82, 195 82 C 212 82, 222 92, 220 115 L 208 136 L 172 136 Z"
                fill="url(#veinBlue)"
                stroke="#0284c7"
                strokeWidth="1.5"
              />

              {/* Right Atrium Auricle */}
              <path
                d="M 125 125 C 105 135, 102 165, 118 185 C 128 175, 134 150, 138 132 Z"
                fill="#be123c"
                opacity="0.9"
              />

              {/* Left Atrium Auricle */}
              <path
                d="M 235 130 C 252 140, 255 168, 242 188 C 234 175, 230 152, 228 135 Z"
                fill="#9f1239"
                opacity="0.9"
              />

              {/* Main Ventricles */}
              <path
                d="M 125 132 C 95 155, 82 195, 100 240 C 118 280, 155 315, 185 330 C 192 333, 198 331, 204 322 C 228 285, 275 235, 268 185 C 262 142, 232 125, 204 125 C 184 125, 168 135, 158 142 C 146 135, 135 132, 125 132 Z"
                fill="url(#heartMuscle)"
                stroke="#e11d48"
                strokeWidth="2.5"
              />

              {/* 3D Specular Highlight Gloss */}
              <path
                d="M 112 165 C 102 195, 114 240, 140 278 C 132 245, 122 205, 130 170 Z"
                fill="url(#specularGlow)"
              />

              {/* Interventricular Groove */}
              <path
                d="M 175 142 C 168 190, 172 245, 188 325"
                stroke="#4c0519"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
              />

              {/* Branching Coronary Arteries */}
              <path
                d="M 175 142 Q 168 200, 175 260 Q 180 295, 186 325"
                stroke="#fecdd3"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
                className="animate-blood-flow"
                strokeDasharray="18 8"
              />
              <path
                d="M 170 180 Q 148 200, 135 220"
                stroke="#fda4af"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 173 225 Q 155 242, 148 262"
                stroke="#fda4af"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 174 210 Q 198 225, 215 240"
                stroke="#fda4af"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 180 155 Q 192 195, 205 245"
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </svg>
        </div>
      </section>

      {/* Network Directory of Enrolled Hospitals */}
      <section id="hospitals" className="w-full pt-4">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-bold text-xs mb-2">
            <Building2 className="h-3.5 w-3.5 text-blue-600" />
            <span>Healthcare Network Directory</span>
          </div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Participating Hospitals</h2>
          <p className="text-slate-600 mt-2 max-w-xl mx-auto text-sm">
            Top medical institutions across the region connected on a single unified healthcare platform.
          </p>
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-500 font-medium">Loading hospital directory...</div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {hospitals.map(h => (
              <div
                key={h.id}
                className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 tracking-wider font-mono">
                      {h.hospitalCode}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      Open & Active
                    </span>
                  </div>
                  <h3 className="font-bold text-lg text-slate-900 mb-1.5">{h.name}</h3>
                  <p className="text-xs text-slate-500 mb-4 line-clamp-2">
                    {h.description || `${h.city}, ${h.state}`}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 text-xs text-slate-600 space-y-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{h.city}, {h.state}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{h.phone || '24x7 Helpdesk'}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 font-semibold">
                    <span>{h._count?.doctors ?? 0} Doctors</span>
                    <span>•</span>
                    <span>{h._count?.departments ?? 0} Departments</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Role Access Portals */}
      <section className="w-full bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 rounded-3xl p-8 md:p-12 text-white shadow-xl relative overflow-hidden">
        <div className="mb-8 max-w-2xl">
          <h2 className="text-3xl font-black mb-2">Access Your Dedicated Portal</h2>
          <p className="text-slate-300 text-sm">
            Whether you are a patient seeking medical care, a doctor treating patients, or a hospital administrator managing staff, select your gateway below.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/login"
            className="bg-slate-800/80 hover:bg-slate-800 p-5 rounded-2xl border border-slate-700 transition-all group hover:border-emerald-500"
          >
            <UserCheck className="h-7 w-7 text-emerald-400 mb-3 group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-base text-white">Patient Portal</h4>
            <p className="text-slate-400 text-xs mt-1">
              Book consultations, view medical records, and grant record-sharing consent.
            </p>
          </Link>

          <Link
            href="/login"
            className="bg-slate-800/80 hover:bg-slate-800 p-5 rounded-2xl border border-slate-700 transition-all group hover:border-blue-500"
          >
            <Stethoscope className="h-7 w-7 text-blue-400 mb-3 group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-base text-white">Doctor Portal</h4>
            <p className="text-slate-400 text-xs mt-1">
              Review daily appointments, conduct consultations, and create clinical reports.
            </p>
          </Link>

          <Link
            href="/login"
            className="bg-slate-800/80 hover:bg-slate-800 p-5 rounded-2xl border border-slate-700 transition-all group hover:border-purple-500"
          >
            <Hospital className="h-7 w-7 text-purple-400 mb-3 group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-base text-white">Hospital Admin</h4>
            <p className="text-slate-400 text-xs mt-1">
              Manage doctor rosters, approve and sign medical reports, and dispatch transfers.
            </p>
          </Link>

          <Link
            href="/login"
            className="bg-slate-800/80 hover:bg-slate-800 p-5 rounded-2xl border border-slate-700 transition-all group hover:border-amber-500"
          >
            <ShieldCheck className="h-7 w-7 text-amber-400 mb-3 group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-base text-white">Network Super Admin</h4>
            <p className="text-slate-400 text-xs mt-1">
              National oversight, onboard new hospitals, manage administrators, and audit logs.
            </p>
          </Link>
        </div>
      </section>

    </div>
  );
}
