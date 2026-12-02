import type { Metadata } from "next";
import "./globals.css";
import Link from "next/link";
import { Building2, Stethoscope, ShieldCheck } from "lucide-react";
import { NotificationProvider } from "@/context/NotificationContext";

export const metadata: Metadata = {
  title: "MediNet | National Multi-Hospital Healthcare Network",
  description: "Unified Multi-Hospital Healthcare Management System connecting patients, doctors, and hospital administrations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900 overflow-x-hidden" suppressHydrationWarning>
        <div className="flex flex-col min-h-screen overflow-x-hidden">
          <header className="bg-white text-slate-900 shadow-sm border-b border-slate-200 sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-4 py-3.5 flex justify-between items-center">
              <Link href="/" className="flex items-center gap-2.5 group">
                <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:bg-blue-700 transition-colors">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-lg tracking-tight text-slate-900">MediNet</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      National Network
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">Unified Multi-Hospital System</p>
                </div>
              </Link>
              <nav className="flex space-x-2 sm:space-x-3 items-center text-sm font-semibold">
                <Link href="/#hospitals" className="text-slate-600 hover:text-blue-600 transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-100">
                  Hospitals
                </Link>
                <Link href="/verify" className="text-slate-600 hover:text-blue-600 transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-100">
                  Verify Report
                </Link>
                <Link href="/register" className="text-slate-600 hover:text-blue-600 transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-100 hidden sm:inline-block">
                  Register
                </Link>
                <Link href="/login" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl font-bold transition-all shadow-sm shadow-blue-600/20">
                  Sign In
                </Link>
              </nav>
            </div>
          </header>
          <main className="flex-grow max-w-7xl mx-auto px-4 py-8 w-full">
            <NotificationProvider>
              {children}
            </NotificationProvider>
          </main>
          <footer className="bg-white text-slate-500 py-8 border-t border-slate-200 text-xs">
            <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-blue-600" />
                <span className="font-bold text-slate-800">MediNet Healthcare Network</span>
                <span>•</span>
                <span>Unified Multi-Hospital Management System</span>
              </div>
              <p className="text-slate-500">© 2026 MediNet National Health Directorate. All rights reserved.</p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
