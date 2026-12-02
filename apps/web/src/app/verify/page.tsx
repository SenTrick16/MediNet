"use client";

import { useState, useRef } from 'react';
import { Upload, ShieldCheck, ShieldAlert, FileText, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';

export default function VerifyPage() {
  const [file, setFile] = useState<File | null>(null);
  const [reportId, setReportId] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [result, setResult] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const processFile = (selectedFile: File) => {
    if (selectedFile.type === 'application/pdf' || selectedFile.name.toLowerCase().endsWith('.pdf')) {
      setFile(selectedFile);
      setResult(null);

      // Auto-populate reportId if filename contains a UUID and field is blank
      const uuidMatch = selectedFile.name.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      if (uuidMatch && (!reportId || reportId.trim() === '')) {
        setReportId(uuidMatch[0]);
      }
    } else {
      setResult({
        valid: false,
        message: 'Invalid file format. Please upload a standard Medical Report PDF document (.pdf).'
      });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragging) setIsDragging(true);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !reportId) return;

    setIsVerifying(true);
    setResult(null);

    try {
      // Read file as base64
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(',')[1];

        const res = await fetch(`${API_BASE_URL}/api/reports/${reportId.trim()}/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ documentBase64: base64 })
        });

        const data = await res.json();
        setResult(data);
        setIsVerifying(false);
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setResult({ valid: false, message: 'An error occurred during verification: ' + (err?.message || 'Network error') });
      setIsVerifying(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto mt-10 px-4">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 p-6 text-white flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 text-emerald-400" />
          <div>
            <h2 className="text-2xl font-bold">Official Report Verification</h2>
            <p className="text-slate-300 text-sm">Verify the official authenticity and tamper-proof digital signature of any medical report.</p>
          </div>
        </div>

        <div className="p-8">
          <form onSubmit={handleVerify} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Report ID</label>
              <input
                type="text"
                required
                value={reportId}
                onChange={(e) => setReportId(e.target.value)}
                placeholder="e.g. e3e2fdcd-5f33-4b14-bf50-01a206ae49f6"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors text-slate-800"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Upload Medical Report (PDF)</label>
              <div
                onDragOver={handleDragOver}
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-1 flex flex-col justify-center items-center px-6 pt-6 pb-6 border-2 border-dashed rounded-xl cursor-pointer transition-all duration-200 ${
                  isDragging
                    ? 'border-blue-500 bg-blue-50/80 scale-[1.01] ring-4 ring-blue-100 shadow-sm'
                    : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50/70 bg-white'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="file-upload"
                  name="file-upload"
                  type="file"
                  accept=".pdf"
                  className="sr-only"
                  onChange={handleFileChange}
                />
                
                <div className="space-y-2 text-center pointer-events-none">
                  <div className={`mx-auto h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                    isDragging ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'
                  }`}>
                    <Upload className="h-6 w-6" />
                  </div>
                  
                  {isDragging ? (
                    <div className="text-blue-600 font-semibold text-sm">
                      Drop your Medical Report PDF here
                    </div>
                  ) : (
                    <div>
                      <span className="text-sm font-semibold text-blue-600 hover:text-blue-500">
                        Choose a PDF file
                      </span>
                      <span className="text-sm text-slate-500"> or drag and drop here</span>
                      <p className="text-xs text-slate-400 mt-1">Official Medical Report PDF (up to 10MB)</p>
                    </div>
                  )}
                </div>
              </div>

              {file && (
                <div className="mt-3 flex items-center justify-between p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg text-emerald-800 text-sm">
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="h-5 w-5 text-emerald-600 flex-shrink-0" />
                    <span className="font-medium truncate">{file.name}</span>
                    <span className="text-xs text-emerald-600">({(file.size / 1024).toFixed(1)} KB)</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-red-600 ml-3 flex-shrink-0"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isVerifying || !file || !reportId}
              className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isVerifying ? 'Verifying with ML-DSA-65...' : 'Verify Cryptographic Signature'}
            </button>
          </form>

          {result && (
            <div className={`mt-8 p-6 rounded-lg border ${result.valid ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
              <div className="flex items-start gap-4">
                {result.valid ? (
                  <CheckCircle2 className="h-8 w-8 text-emerald-600 flex-shrink-0" />
                ) : (
                  <XCircle className="h-8 w-8 text-red-600 flex-shrink-0" />
                )}
                <div className="w-full">
                  <h3 className={`text-lg font-bold ${result.valid ? 'text-emerald-900' : 'text-red-900'}`}>
                    {result.valid ? '✓ Cryptographically Verified' : '⚠ Signature Invalid or Document Modified'}
                  </h3>
                  <p className={`mt-1 text-sm ${result.valid ? 'text-emerald-700' : 'text-red-700'}`}>
                    {result.message}
                  </p>
                  
                  {result.valid && (
                    <div className="mt-4 bg-white/70 p-4 rounded-md text-sm text-slate-800 space-y-2 border border-emerald-100">
                      {result.hospitalName && (
                        <p><span className="font-semibold text-slate-600">Certified Hospital:</span> {result.hospitalName}</p>
                      )}
                      <p><span className="font-semibold text-slate-600">Algorithm:</span> {result.algorithm}</p>
                      <p><span className="font-semibold text-slate-600">Key ID:</span> <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">{result.keyId}</code></p>
                      <p className="truncate" title={result.documentHash}>
                        <span className="font-semibold text-slate-600">Document Hash:</span> <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">{result.documentHash}</code>
                      </p>
                      <p><span className="font-semibold text-slate-600">Signed At:</span> {new Date(result.signedAt).toLocaleString()}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
