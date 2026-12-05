import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import Link from 'next/link';
import './globals.css';
import CursorTrail from '../components/CursorTrail';
import NavbarClient from '../components/NavbarClient';
import { AuthProvider } from '../context/AuthContext';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'IT Student Resource Portal',
  description: 'Notes, Labs, Syllabus & Academic Resources for B.Tech IT Students',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#090d16',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col bg-[#090d16] text-slate-100 font-sans">
        <AuthProvider>
          {/* Desktop-only subtle cursor trail (zero mobile canvas cost) */}
          <div className="hidden md:block">
            <CursorTrail />
          </div>

          {/* Dedicated DesktopNavbar + MobileHeader + MobileBottomNav */}
          <NavbarClient />

          {/* Content area clears fixed MobileBottomNav on mobile */}
          <main className="flex-1 flex flex-col relative bg-portal-grid pb-20 md:pb-0">
            {children}
          </main>

          {/* Compact Desktop Footer (Mobile uses MobileBottomNav + Portal slide to prevent vertical bloat) */}
          <footer className="hidden md:block bg-[#090d16] border-t border-slate-800/80 py-8 text-xs text-slate-400 mt-auto relative z-10">
            <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-md bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-mono text-[10px] font-bold">
                  IT
                </span>
                <span className="font-semibold text-slate-200">IT Resource Portal</span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-500">
                  © {new Date().getFullYear()} B.Tech IT Department Archive
                </span>
              </div>
              <div className="flex items-center gap-6 font-medium text-slate-400">
                <Link href="/" className="hover:text-slate-100 transition-colors">
                  Home
                </Link>
                <Link href="/subjects" className="hover:text-slate-100 transition-colors">
                  Subjects
                </Link>
                <Link href="/resources" className="hover:text-slate-100 transition-colors">
                  Resources
                </Link>
                <Link href="/admin/login" className="hover:text-indigo-300 transition-colors">
                  Admin CMS
                </Link>
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
