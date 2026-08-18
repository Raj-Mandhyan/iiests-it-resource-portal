import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import Link from 'next/link';
import './globals.css';
import CursorTrail from '../components/CursorTrail';
import NavbarClient from '../components/NavbarClient';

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
  description: 'Notes, Labs, Syllabus & Academic Resources for IT Students',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-855 dark:bg-slate-950 dark:text-slate-100 font-sans transition-colors duration-300">
        {/* Optimized Canvas Cursor Trail */}
        <CursorTrail />

        {/* Premium Portal Navbar Client */}
        <NavbarClient />
        
        <main className="flex-1 flex flex-col relative bg-tech-grid">
          {children}
        </main>
        
        {/* Polished Academic/Tech Footer */}
        <footer className="bg-white dark:bg-slate-950/40 border-t border-slate-200/60 dark:border-slate-900 py-12 text-xs text-slate-500 dark:text-slate-455 mt-auto relative z-10">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-8 border-b border-slate-200/50 dark:border-slate-900">
              <div className="md:col-span-2 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-slate-900 dark:text-white">IT Resource</span>
                  <span className="font-mono text-[8px] px-1 py-0.2 rounded bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 font-bold tracking-widest uppercase">PORTAL</span>
                </div>
                <p className="max-w-sm text-slate-400 dark:text-slate-500 leading-relaxed text-xs">
                  A premium academic archive for B.Tech Information Technology students. Built to offer easy accessibility to lecture notes, syllabus plans, and lab guides.
                </p>
              </div>
              <div className="space-y-2">
                <h4 className="font-bold text-slate-800 dark:text-slate-300 uppercase tracking-wider text-[10px]">Directory</h4>
                <ul className="space-y-1.5 font-medium text-slate-450 dark:text-slate-500">
                  <li>
                    <Link href="/" className="hover:text-indigo-650 dark:hover:text-indigo-400 transition-colors">Portal Home</Link>
                  </li>
                  <li>
                    <Link href="/subjects" className="hover:text-indigo-650 dark:hover:text-indigo-400 transition-colors">All Subjects</Link>
                  </li>
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-bold text-slate-800 dark:text-slate-300 uppercase tracking-wider text-[10px]">Administration</h4>
                <ul className="space-y-1.5 font-medium text-slate-450 dark:text-slate-500">
                  <li>
                    <Link href="/admin/login" className="hover:text-indigo-650 dark:hover:text-indigo-400 transition-colors">Admin CMS Access</Link>
                  </li>
                </ul>
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row justify-between items-center pt-8 text-[10px] text-slate-400 dark:text-slate-600 gap-4">
              <p>© {new Date().getFullYear()} IT Resource Portal. Built for departmental curriculum tracking.</p>
              <div className="flex gap-4">
                <span>Production Environment</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse mt-1" />
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
