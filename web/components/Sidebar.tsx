'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  MapPin,
  Users,
  ShieldAlert,
  Building2,
  FileSpreadsheet,
  Settings,
  LogOut,
  Layers,
} from 'lucide-react';
import { useAuth } from '@/lib/authContext';

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const navItems = [
    { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Live GIS Tracking', href: '/tracking', icon: MapPin },
    { label: 'Employees & Wards', href: '/employees', icon: Users },
    { label: 'Municipal Wards', href: '/wards', icon: Layers },
    { label: 'Geofence Breaches', href: '/geofence-events', icon: ShieldAlert },
    { label: 'Official Reports', href: '/reports', icon: FileSpreadsheet },
    { label: 'Departments', href: '/departments', icon: Building2 },
    { label: 'Settings', href: '/settings', icon: Settings },
  ];

  if (pathname === '/login') return null;

  return (
    <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col min-h-screen border-r border-slate-800">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-800 flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-sky-600 flex items-center justify-center font-bold text-white shadow-md">
          GP
        </div>
        <div>
          <h1 className="font-bold text-base tracking-wide text-white">GeoPresence</h1>
          <p className="text-xs text-sky-400 font-medium">SMKC Sangli • 2026</p>
        </div>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User Footer */}
      {user && (
        <div className="p-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between">
          <div className="overflow-hidden">
            <p className="text-xs font-semibold text-slate-200 truncate">{user.fullName}</p>
            <p className="text-[11px] text-sky-400 truncate">{user.roles[0] || 'Official'}</p>
          </div>
          <button
            onClick={() => logout()}
            title="Log Out"
            className="p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-red-400 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}
    </aside>
  );
}
