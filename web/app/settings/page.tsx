'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
import { Settings, Server, Database, Smartphone, CheckCircle, AlertCircle } from 'lucide-react';

export default function SettingsPage() {
  const { t } = useLanguage();
  const [mobileConfig, setMobileConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        setError(null);
        const res = await api.request('/config/mobile');
        setMobileConfig(res.data);
      } catch (err: any) {
        setError(err.message || 'Failed to load system configuration.');
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, []);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto bg-white">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-blue-700" />
          <span>{t('settingsTitle')}</span>
        </h1>
        <p className="text-xs text-slate-600">{t('settingsSubtitle')}</p>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Remote Configuration Card */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold border-b pb-3">
            <Smartphone className="w-5 h-5 text-sky-600" />
            <h3 className="text-sm">Mobile Runtime Parameters</h3>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400">Loading parameters...</p>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Background GPS Polling Interval</span>
                <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                  {mobileConfig?.gpsIntervalSeconds} seconds (5 Mins)
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Min Acceptable GPS Accuracy</span>
                <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                  {mobileConfig?.minGpsAccuracyMeters} meters
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Geofence Boundary Jitter Tolerance</span>
                <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                  {mobileConfig?.geofenceToleranceMeters} meters
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Offline Queue Sync Batch Limit</span>
                <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                  {mobileConfig?.offlineQueueBatchLimit} points
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-600">Civic Maintenance Mode</span>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                  {mobileConfig?.maintenanceMode ? 'Active' : 'Disabled (Operational)'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Database & Architecture Status */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold border-b pb-3">
            <Database className="w-5 h-5 text-emerald-600" />
            <h3 className="text-sm">Database & Portability Attestation</h3>
          </div>

          <div className="space-y-3 text-xs text-slate-600">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span>Database Access Layer</span>
              <span className="font-bold text-slate-800">Repository Pattern (DAL)</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span>Oracle Database 12c Readiness</span>
              <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                <CheckCircle className="w-3.5 h-3.5" />
                <span>100% ANSI Portable</span>
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span>GIS Geofence Engine</span>
              <span className="font-bold text-slate-800">Node.js Ray-Casting PIP</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span>PostGIS Dependency</span>
              <span className="font-bold text-slate-800">None (Pure Math/Geo)</span>
            </div>
          </div>
        </div>

        {/* OTA Strategy Status */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4 md:col-span-2">
          <div className="flex items-center gap-2 text-slate-900 font-bold border-b pb-3">
            <Server className="w-5 h-5 text-amber-600" />
            <h3 className="text-sm">OTA Update & Distribution Architecture</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3 bg-slate-50 border rounded-lg space-y-1">
              <h4 className="font-bold text-slate-900">Tier 1: Dart OTA Code Push</h4>
              <p className="text-slate-500">
                Shorebird Code Push evaluated and configured across development, staging, and production release channels.
              </p>
            </div>

            <div className="p-3 bg-slate-50 border rounded-lg space-y-1">
              <h4 className="font-bold text-slate-900">Tier 2: Native Android Builds</h4>
              <p className="text-slate-500">
                Native Foreground Service, AndroidManifest, and permissions distributed via signed SMKC enterprise APK with SHA-256 integrity verification.
              </p>
            </div>

            <div className="p-3 bg-slate-50 border rounded-lg space-y-1">
              <h4 className="font-bold text-slate-900">Tier 3: Dynamic Remote Config</h4>
              <p className="text-slate-500">
                Server-side configurable polling intervals, accuracy tolerances, and maintenance banners updated without client recompilation.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
