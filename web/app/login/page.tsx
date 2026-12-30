'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/authContext';
import { AppLang, LANGUAGE_LABELS, useLanguage } from '@/lib/i18n';
import { Lock, User, Eye, EyeOff, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const { lang, setLang, t } = useLanguage();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waitingForLogout, setWaitingForLogout] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState(15);

  const attemptLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await login({ username, password });
      setWaitingForLogout(false);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || t('errINVALID_CREDENTIALS'));
      if (err?.status === 409 || err?.code === 'ACTIVE_SESSION_EXISTS') {
        setWaitingForLogout(true);
        setRetryCountdown(15);
      } else {
        setWaitingForLogout(false);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!waitingForLogout || loading) return;
    if (retryCountdown <= 0) {
      void attemptLogin();
      return;
    }
    const timer = setTimeout(() => setRetryCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [waitingForLogout, retryCountdown, loading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await attemptLogin();
  };

  const handleQuickLogin = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="max-w-md w-full bg-white rounded-xl border border-slate-300 p-6 sm:p-8 space-y-5">
        {/* Language Selector */}
        <div className="flex justify-end gap-1.5">
          {(['en', 'mr', 'kn'] as AppLang[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                lang === l
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {LANGUAGE_LABELS[l]}
            </button>
          ))}
        </div>

        {/* Simple Municipal Header */}
        <div className="text-center space-y-1.5">
          <img
            src="/smkc-logo.png"
            alt="SMKC Logo"
            className="w-16 h-16 mx-auto rounded-full object-contain"
          />
          <h1 className="text-2xl font-bold text-slate-900">{t('brandTitle')}</h1>
          <p className="text-xs font-bold text-blue-800 uppercase">{t('brandSubtitle')}</p>
          <p className="text-xs text-slate-600">{t('loginSubtitle')}</p>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-300 rounded-lg space-y-1.5 text-red-800 text-xs font-medium">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            {waitingForLogout && (
              <div className="flex items-center justify-between pt-1 text-[11px] text-red-700">
                <span>Auto-checking in {retryCountdown}s...</span>
                <button
                  type="button"
                  onClick={() => setWaitingForLogout(false)}
                  className="font-bold underline hover:text-red-900"
                >
                  Stop
                </button>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-xs font-bold text-slate-800 mb-1.5">
              {t('username')}
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="superadmin / admin / sup_sangli"
                className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-bold text-slate-800 mb-1.5">
              {t('password')}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-10 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-slate-600 hover:text-slate-900"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-lg text-sm transition disabled:opacity-50"
          >
            {loading ? t('authenticating') : t('signIn')}
          </button>
        </form>

        <div className="text-center pt-2 flex flex-col gap-1.5">
          <Link
            href="/availability"
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Public Ward Service Availability →
          </Link>
          <Link
            href="/feedback"
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Citizen Review &amp; Complaints Form →
          </Link>
        </div>

        {/* Development-Only Demo Credentials */}
        {process.env.NODE_ENV !== 'production' && (
          <div className="pt-4 border-t border-slate-200 space-y-2">
            <p className="text-[11px] font-bold text-amber-800 uppercase text-center">
              {t('devDemoTitle')}
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleQuickLogin('superadmin', 'Admin@123')}
                className="p-2.5 bg-slate-50 hover:bg-slate-100 text-slate-900 rounded border border-slate-300 text-left"
              >
                <div className="font-bold text-blue-800">Super Admin</div>
                <div className="text-[11px] text-slate-600">superadmin</div>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('sup_sangli', 'Supervisor@123')}
                className="p-2.5 bg-slate-50 hover:bg-slate-100 text-slate-900 rounded border border-slate-300 text-left"
              >
                <div className="font-bold text-green-800">Supervisor</div>
                <div className="text-[11px] text-slate-600">sup_sangli</div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
