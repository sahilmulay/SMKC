import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/authContext';
import { Sidebar } from '@/components/Sidebar';

export const metadata: Metadata = {
  title: 'GeoPresence - SMKC Civic Innovation Forum 2026',
  description: 'Municipal Employee Attendance & Continuous Ward Field Presence System',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen bg-slate-50 text-slate-900 font-sans antialiased">
        <AuthProvider>
          <Sidebar />
          <main className="flex-1 overflow-y-auto">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
