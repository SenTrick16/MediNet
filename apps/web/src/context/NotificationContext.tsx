"use client";

import React, { createContext, useContext, useState, useRef } from 'react';
import { X } from 'lucide-react';

export type NotificationType = 'success' | 'error' | 'info' | 'warning';

export interface NotificationOptions {
  type?: NotificationType;
  title: string;
  message?: string;
  actionLabel?: string;
  autoCloseMs?: number; // Defaults to 3500ms; 0 to disable
  onAction?: () => void;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: 'info' | 'warning' | 'danger';
}

interface NotificationContextType {
  showNotification: (options: NotificationOptions) => void;
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  // Notification State
  const [notification, setNotification] = useState<NotificationOptions | null>(null);

  // Confirm Dialog State
  const [confirmDialog, setConfirmDialog] = useState<{
    options: ConfirmOptions;
    resolve: (val: boolean) => void;
  } | null>(null);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const clearNotification = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setNotification(null);
  };

  const showNotification = (opts: NotificationOptions) => {
    clearNotification();
    const autoClose = opts.autoCloseMs !== undefined ? opts.autoCloseMs : 3500;
    setNotification({ ...opts, autoCloseMs: autoClose });

    if (autoClose > 0) {
      timerRef.current = setTimeout(() => {
        clearNotification();
      }, autoClose);
    }
  };

  const showConfirm = (options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmDialog({ options, resolve });
    });
  };

  const handleConfirmAction = (value: boolean) => {
    if (confirmDialog) {
      confirmDialog.resolve(value);
      setConfirmDialog(null);
    }
  };

  return (
    <NotificationContext.Provider value={{ showNotification, showConfirm }}>
      {children}

      {/* 1. CLEAN, MODERN MESSAGE BOX (REPLACES BROWSER ALERT) */}
      {notification && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          {/* Subtle dim backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity duration-200 animate-fadeIn"
            onClick={clearNotification}
          />

          {/* Clean Message Box */}
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 z-10 animate-scaleUpSpring text-left">
            <div className="flex justify-between items-start gap-4">
              <div className="flex-1 pr-2">
                <h3 className="text-base font-bold text-slate-900 leading-snug">
                  {notification.title}
                </h3>
                {notification.message && (
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    {notification.message}
                  </p>
                )}
              </div>
              <button
                onClick={clearNotification}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => {
                  if (notification.onAction) notification.onAction();
                  clearNotification();
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all cursor-pointer"
              >
                {notification.actionLabel || 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. CLEAN CONFIRMATION DIALOG (REPLACES BROWSER CONFIRM) */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity duration-200 animate-fadeIn"
            onClick={() => handleConfirmAction(false)}
          />

          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 z-10 animate-scaleUpSpring text-left">
            <h3 className="text-base font-bold text-slate-900 mb-2">
              {confirmDialog.options.title}
            </h3>

            <p className="text-xs text-slate-600 leading-relaxed mb-6">
              {confirmDialog.options.message}
            </p>

            <div className="flex gap-2.5 justify-end">
              <button
                onClick={() => handleConfirmAction(false)}
                className="py-2 px-4 rounded-xl font-bold text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                {confirmDialog.options.cancelText || 'Cancel'}
              </button>
              <button
                onClick={() => handleConfirmAction(true)}
                className={`py-2 px-4 rounded-xl font-bold text-xs text-white shadow-sm transition-all cursor-pointer ${
                  confirmDialog.options.type === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {confirmDialog.options.confirmText || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return ctx;
}
