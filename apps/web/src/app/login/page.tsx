"use client";

import { useState, useRef } from 'react';
import { Lock, ShieldCheck, Building2, Stethoscope, User, ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { API_BASE_URL } from '@/lib/api';

const DEMO_PERSONAS = [
  {
    roleLabel: 'Platform Super Admin',
    email: 'superadmin@pqc-health.gov.in',
    password: 'Password123!',
    badge: 'Central Platform',
    icon: ShieldCheck,
    color: 'amber'
  },
  {
    roleLabel: 'Hospital Admin (City Care)',
    email: 'admin@citycare.org',
    password: 'Password123!',
    badge: 'City Care Hospital (CCH-001)',
    icon: Building2,
    color: 'purple'
  },
  {
    roleLabel: 'Hospital Admin (Apollo)',
    email: 'admin@apollo.org',
    password: 'Password123!',
    badge: 'Apollo Hospital (ADH-002)',
    icon: Building2,
    color: 'indigo'
  },
  {
    roleLabel: 'Hospital Admin (Sunrise)',
    email: 'admin@sunrise.org',
    password: 'Password123!',
    badge: 'Sunrise Hospital (SMC-003)',
    icon: Building2,
    color: 'amber'
  },
  {
    roleLabel: 'Hospital Admin (LifeLine)',
    email: 'admin@lifeline.org',
    password: 'Password123!',
    badge: 'LifeLine Hospital (LLH-004)',
    icon: Building2,
    color: 'emerald'
  },
  {
    roleLabel: 'Attending Doctor (City Care)',
    email: 'dr.ram@citycare.org',
    password: 'Password123!',
    badge: 'Cardiology (City Care)',
    icon: Stethoscope,
    color: 'blue'
  },
  {
    roleLabel: 'Multi-Hospital Patient',
    email: 'aditya@example.com',
    password: 'Password123!',
    badge: 'Enrolled: City Care & Apollo',
    icon: User,
    color: 'emerald'
  }
];

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const formRef = useRef<HTMLFormElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));

      // Redirect based on administrative / clinical tier
      if (data.user.role === 'SUPER_ADMIN' || data.user.isSuperAdmin) {
        router.push('/dashboard/superadmin');
      } else if (data.user.role === 'HOSPITAL_ADMIN' || data.user.role === 'ADMIN') {
        router.push('/dashboard/admin');
      } else if (data.user.role === 'DOCTOR') {
        router.push('/dashboard/doctor');
      } else {
        router.push('/dashboard/patient');
      }

    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const applyDemo = (demo: typeof DEMO_PERSONAS[0]) => {
    setEmail(demo.email);
    setPassword(demo.password);
    setError('');

    // Smoothly and directly scroll to the top of the login portal so user can sign in immediately
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (formRef.current) {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // Automatically focus the Sign In button for instant 1-click or Enter key submission
    setTimeout(() => {
      submitButtonRef.current?.focus();
    }, 150);
  };

  return (
    <div className="max-w-2xl mx-auto my-8">
      <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 p-8 text-white text-center relative overflow-hidden">
          <div className="w-14 h-14 rounded-2xl bg-blue-600/30 border border-blue-500/50 flex items-center justify-center mx-auto mb-3 text-blue-400">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">National Healthcare Network Portal</h2>
          <p className="text-slate-400 mt-1 text-xs">Single Sign-On Healthcare Gateway</p>
        </div>

        <div className="p-8">
          {error && (
            <div className="bg-red-50 text-red-700 p-3.5 rounded-xl mb-6 text-sm font-medium border border-red-200 flex items-center gap-2">
              <span className="font-bold">Error:</span> {error}
            </div>
          )}

          <form ref={formRef} onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors bg-slate-50 text-sm font-medium"
                placeholder="name@domain.gov.in"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">Password</label>
                <a href="/forgot-password" className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors">
                  Forgot Password?
                </a>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors bg-slate-50 text-sm font-medium"
                placeholder="••••••••"
              />
            </div>

            <button
              ref={submitButtonRef}
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition-all flex items-center justify-center gap-2 mt-4 cursor-pointer"
            >
              {loading ? 'Authenticating...' : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Personas Auto-Fill */}
          <div className="mt-8 pt-6 border-t border-slate-200">
            <h4 className="text-xs font-black text-slate-500 uppercase tracking-wider mb-3 text-center">
              Quick Test Personas (Click to Auto-fill)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_PERSONAS.map((demo, idx) => {
                const Icon = demo.icon;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => applyDemo(demo)}
                    className="p-3 text-left rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 transition-all group flex items-start gap-2.5 bg-slate-50/70"
                  >
                    <div className="p-1.5 rounded-lg bg-white border border-slate-200 group-hover:border-blue-300 text-slate-700 shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs text-slate-900 truncate">{demo.roleLabel}</div>
                      <div className="text-[11px] text-blue-600 font-medium truncate">{demo.badge}</div>
                      <div className="text-[10px] text-slate-400 truncate">{demo.email}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 text-center text-xs text-slate-600">
              New patient? <a href="/register" className="text-blue-600 hover:text-blue-800 font-bold ml-1">Register for a Patient Account</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
