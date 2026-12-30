'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/authContext';
import { AppLang, LANGUAGE_LABELS, useLanguage } from '@/lib/i18n';
import { VoiceGuidanceCard } from '@/components/VoiceGuidanceCard';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  MessageSquareWarning,
  Search,
  ArrowRight,
  MapPin,
} from 'lucide-react';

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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const notice = sessionStorage.getItem('smkc_logout_notice');
    if (notice) {
      sessionStorage.removeItem('smkc_logout_notice');
      setError(notice);
    }
  }, []);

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

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col">
      <div className="civic-accent-line" />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-4xl w-full bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/50 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Institutional Brand Panel */}
          <div className="lg:col-span-5 civic-split-panel text-white p-8 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="w-16 h-16 rounded-full bg-white p-1.5 shadow-md">
                <img
                  src="/smkc-logo.png"
                  alt="Sangli Miraj Kupwad Municipal Corporation"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                  Official Civic Portal
                </p>
                <h1 className="text-2xl font-bold tracking-tight mt-1">
                  {t('brandTitle')}
                </h1>
                <p className="text-sm text-blue-100 mt-1">
                  Sangli Miraj Kupwad Municipal Corporation
                </p>
              </div>
              <p className="text-xs text-blue-100/85 leading-relaxed">
                Unified field attendance monitoring, live ward supervision, citizen grievance redressal, and audited reporting.
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-200/80">
                Public Services
              </p>
              <Link
                href="/availability"
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 transition text-xs font-semibold"
              >
                <span className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-sky-300" />
                  Ward Service Availability
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-80" />
              </Link>
              <Link
                href="/feedback"
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 transition text-xs font-semibold"
              >
                <span className="flex items-center gap-2.5">
                  <MessageSquareWarning className="w-4 h-4 text-amber-300" />
                  Submit Citizen Complaint
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-80" />
              </Link>
              <Link
                href="/feedback"
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 transition text-xs font-semibold"
              >
                <span className="flex items-center gap-2.5">
                  <Search className="w-4 h-4 text-emerald-300" />
                  Track Complaint Ticket
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-80" />
              </Link>
            </div>
          </div>

          {/* Right Sign-In Form Panel */}
          <div className="lg:col-span-7 p-6 sm:p-10 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Sign In</h2>
                <p className="text-xs text-slate-500 mt-0.5">{t('loginSubtitle')}</p>
              </div>
              <div className="grid grid-cols-3 gap-0.5 p-1 bg-slate-100 rounded-xl shrink-0">
                {(['en', 'mr', 'kn'] as AppLang[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLang(l)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      lang === l
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:bg-white/70 hover:text-[#0f2f4f]'
                    }`}
                  >
                    {LANGUAGE_LABELS[l]}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1 text-rose-800 text-xs font-medium">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
                {waitingForLogout && (
                  <p className="pl-6 text-[11px] text-rose-700">
                    Waiting for previous session logout — retrying automatically in {retryCountdown}s...
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t('username')}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="superadmin / admin / sup_sangli"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#0f2f4f] focus:ring-2 focus:ring-[#0f2f4f]/10 transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t('password')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#0f2f4f] focus:ring-2 focus:ring-[#0f2f4f]/10 transition"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white font-semibold text-sm transition shadow-sm disabled:opacity-50"
              >
                {loading ? t('authenticating') : t('signIn')}
              </button>
            </form>

            <VoiceGuidanceCard contextKey="login" />

            {process.env.NODE_ENV !== 'production' && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  {t('devDemoTitle')}
                </p>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('superadmin');
                      setPassword('Admin@123');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-[#eef3f8] border border-slate-200/80 hover:border-[#93b4d4] text-left transition"
                  >
                    <div className="font-semibold text-slate-900">Super Admin</div>
                    <div className="text-[11px] text-slate-500">superadmin</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('sup_sangli');
                      setPassword('Supervisor@123');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200/80 hover:border-emerald-300 text-left transition"
                  >
                    <div className="font-semibold text-emerald-700">Supervisor</div>
                    <div className="text-[11px] text-slate-500">sup_sangli</div>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
