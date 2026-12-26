import type { Metadata } from 'next';
import './globals.css';
import { LanguageProvider } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/themeContext';
import { AuthProvider } from '@/lib/authContext';
import { AuthGuard } from '@/components/AuthGuard';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Sidebar } from '@/components/Sidebar';

export const metadata: Metadata = {
  title: 'SMKC GeoPresence — Civic Innovation Forum 2026',
  description: 'Municipal Employee Attendance & Field Presence Management Console',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="flex flex-col lg:flex-row min-h-screen bg-white text-slate-900 font-sans antialiased">
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>
              <Sidebar />
              <main className="flex-1 min-w-0 overflow-y-auto pt-14 lg:pt-0 bg-white">
                <ErrorBoundary>
                  <AuthGuard>{children}</AuthGuard>
                </ErrorBoundary>
              </main>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
