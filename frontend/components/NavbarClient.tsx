'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { api } from '../lib/api';

interface UserSession {
  id: string;
  gsuiteEmail: string;
  email: string;
  role: string;
  name?: string | null;
}

export default function NavbarClient() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const pathname = usePathname();

  // Load current authenticated user session
  const checkSession = async () => {
    try {
      const res = await api.getMe();
      if (res.success && res.data) {
        setUser(res.data);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkSession();
  }, [pathname]);

  // Close the menu when route changes
  useEffect(() => {
    setIsMenuOpen(false);
  }, [pathname]);

  // Handle Escape key to close menu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isMenuOpen]);

  const handleLogout = async () => {
    const res = await api.logout();
    if (res.success) {
      window.location.href = '/';
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0][0].toUpperCase();
  };

  return (
    <>
      <nav className="sticky top-0 z-40 bg-slate-950/80 backdrop-blur-xl border-b border-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex gap-8 items-center">
              <Link href="/" className="flex items-center gap-2 group">
                <span className="text-lg font-black tracking-tight bg-gradient-to-r from-indigo-400 via-violet-400 to-cyan-400 bg-clip-text text-transparent group-hover:opacity-90 transition-opacity">
                  IT Resource
                </span>
                <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-indigo-400/10 text-indigo-400 border border-indigo-450/20 font-extrabold tracking-widest uppercase">
                  Portal
                </span>
              </Link>
              <div className="hidden sm:flex sm:gap-6 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Link
                  href="/"
                  className={`py-1 relative transition-colors after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-0 hover:after:w-full after:bg-indigo-400 after:transition-all ${
                    pathname === '/' ? 'text-indigo-400 font-bold' : 'hover:text-indigo-400'
                  }`}
                >
                  Home
                </Link>
                <Link
                  href="/subjects"
                  className={`py-1 relative transition-colors after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-0 hover:after:w-full after:bg-indigo-400 after:transition-all ${
                    pathname.startsWith('/subjects') ? 'text-indigo-400 font-bold' : 'hover:text-indigo-400'
                  }`}
                >
                  Subjects
                </Link>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-4">
              <Link
                href="/subjects"
                className="relative group overflow-hidden px-3.5 py-2 text-[10px] sm:text-xs font-bold text-white bg-indigo-650 hover:bg-indigo-550 rounded-lg shadow-sm transition-all duration-200 active:scale-95 border border-indigo-500/30"
              >
                <span className="relative z-10 flex items-center gap-1">
                  Browse Catalog
                  <span className="group-hover:translate-x-0.5 transition-transform">→</span>
                </span>
                <div className="absolute inset-0 bg-gradient-to-r from-indigo-500 to-violet-650 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              </Link>

              {/* Dynamic Header User Menu Trigger */}
              {!loading && user ? (
                <button
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  className="flex items-center justify-center w-8 h-8 rounded-full bg-indigo-950/45 text-indigo-400 font-mono font-bold text-[11px] border border-indigo-850/80 hover:bg-indigo-900/50 cursor-pointer transition-all duration-150 active:scale-95"
                  aria-label="Open profile menu"
                  aria-expanded={isMenuOpen}
                >
                  {getInitials(user.name)}
                </button>
              ) : (
                <button
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  className="p-2 text-slate-400 hover:text-slate-200 bg-slate-900 hover:bg-slate-850 rounded-lg border border-slate-800 transition-all duration-150 active:scale-95 cursor-pointer"
                  aria-label="Open portal navigation menu"
                  aria-expanded={isMenuOpen}
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Navigation Command Center Drawer */}
      {isMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end p-4 sm:p-6 bg-slate-950/70 backdrop-blur-md animate-fade-in"
          onClick={() => setIsMenuOpen(false)}
        >
          {/* Drawer Container (Strict Premium Dark Slate) */}
          <div
            className="w-full max-w-md bg-slate-900 border border-slate-800 shadow-2xl rounded-3xl p-6 sm:p-8 flex flex-col h-full max-h-[85vh] sm:max-h-[680px] relative overflow-hidden tech-clip animate-slide-in-right"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Ambient orange backdrop decoration */}
            <div className="absolute top-0 right-0 w-48 h-48 opacity-10 pointer-events-none">
              <div className="absolute inset-0 rounded-full bg-orange-500/30 blur-[60px]" />
            </div>

            {/* Menu Header with dynamic identity */}
            {!loading && user ? (
              <div className="flex items-center gap-3.5 border-b border-slate-800 pb-4 relative z-10 text-left">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-indigo-950/50 text-indigo-400 font-mono font-bold text-xs border border-indigo-850">
                  {getInitials(user.name)}
                </div>
                <div className="leading-tight">
                  <h3 className="text-sm font-black text-white uppercase tracking-tight">
                    {user.name || 'Portal User'}
                  </h3>
                  <p className="text-[9px] text-slate-500 font-mono font-bold uppercase tracking-wider mt-0.5">
                    {user.role} // {user.gsuiteEmail || user.email}
                  </p>
                </div>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="ml-auto p-1.5 text-slate-400 hover:text-slate-200 bg-slate-950 border border-slate-850 rounded-lg transition-colors cursor-pointer"
                  aria-label="Close menu"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ) : (
              <div className="flex justify-between items-center border-b border-slate-800 pb-4 relative z-10">
                <div>
                  <span className="text-[8px] font-mono font-black text-orange-500 uppercase tracking-widest leading-none">
                    PORTAL_NAV_SHELL
                  </span>
                  <h3 className="text-sm font-black text-white uppercase tracking-tight mt-0.5">
                    Command Terminal
                  </h3>
                </div>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-200 bg-slate-955 bg-slate-950 border border-slate-850 rounded-lg transition-colors cursor-pointer"
                  aria-label="Close menu"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            )}

            {/* Menu Sections (scrollable content) */}
            <div className="flex-1 overflow-y-auto space-y-6 py-5 pr-1 relative z-10 scrollbar-thin">
              
              {/* Category 1: NAVIGATION */}
              <div className="space-y-2">
                <h4 className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">
                  // NAVIGATION
                </h4>
                <div className="grid grid-cols-1 gap-2">
                  <Link
                    href="/"
                    className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/40 hover:bg-slate-900 border border-slate-850 transition-all group"
                  >
                    <div className="p-2 bg-indigo-950/40 text-indigo-400 rounded-lg border border-indigo-900/30 group-hover:scale-95 transition-transform">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
                      </svg>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-200 group-hover:text-indigo-400 transition-colors uppercase tracking-wider">Home terminal</div>
                      <div className="text-[10px] text-slate-450 mt-0.5">Return to student main gate deck.</div>
                    </div>
                  </Link>

                  <Link
                    href="/subjects"
                    className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/40 hover:bg-slate-900 border border-slate-850 transition-all group"
                  >
                    <div className="p-2 bg-indigo-950/40 text-indigo-400 rounded-lg border border-indigo-900/30 group-hover:scale-95 transition-transform">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
                      </svg>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-200 group-hover:text-indigo-400 transition-colors uppercase tracking-wider">Browse Resources</div>
                      <div className="text-[10px] text-slate-455 text-slate-450 mt-0.5">List of curriculum subject maps.</div>
                    </div>
                  </Link>
                </div>
              </div>

              {/* Category 2: MY ACCOUNT (Strictly for JUNIOR role) */}
              {!loading && user && user.role === 'JUNIOR' && (
                <div className="space-y-2">
                  <h4 className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">
                    // MY ACCOUNT
                  </h4>
                  <div className="grid grid-cols-1 gap-2">
                    <Link
                      href="/profile"
                      className="flex items-center gap-3 p-3 rounded-xl bg-slate-955/40 bg-slate-950/40 hover:bg-slate-900 border border-slate-850 transition-all group"
                    >
                      <div className="p-2 bg-indigo-950/40 text-indigo-400 rounded-lg border border-indigo-900/30 group-hover:scale-95 transition-transform">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17.982 18.725A7.488 7.488 0 0012 15.75a7.488 7.488 0 00-5.982 2.975m11.963 0a9 9 0 10-11.963 0m11.963 0A8.966 8.966 0 0112 21a8.966 8.966 0 01-5.982-2.275M15 9.75a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-200 group-hover:text-indigo-400 transition-colors uppercase tracking-wider">Profile Card</div>
                        <div className="text-[10px] text-slate-450 mt-0.5">View and verify IT Personal identity.</div>
                      </div>
                    </Link>

                    <Link
                      href="/profile"
                      className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/40 hover:bg-slate-900 border border-slate-850 transition-all group"
                    >
                      <div className="p-2 bg-indigo-950/40 text-indigo-400 rounded-lg border border-indigo-900/30 group-hover:scale-95 transition-transform">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                        </svg>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-200 group-hover:text-indigo-400 transition-colors uppercase tracking-wider">Edit Profile</div>
                        <div className="text-[10px] text-slate-450 mt-0.5">Modify parameters or update password.</div>
                      </div>
                    </Link>
                  </div>
                </div>
              )}

              {/* Category 3: ADMINISTRATION (Strictly for ADMIN role) */}
              {!loading && user && user.role === 'ADMIN' && (
                <div className="space-y-2">
                  <h4 className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">
                    // ADMINISTRATION
                  </h4>
                  <div className="grid grid-cols-1 gap-2">
                    <Link
                      href="/admin"
                      className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/40 hover:bg-slate-900 border border-slate-850 transition-all group"
                    >
                      <div className="p-2 bg-indigo-950/40 text-indigo-400 rounded-lg border border-indigo-900/30 group-hover:scale-95 transition-transform">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
                        </svg>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-200 group-hover:text-indigo-400 transition-colors uppercase tracking-wider">Admin Dashboard</div>
                        <div className="text-[10px] text-slate-450 mt-0.5">Control overview status and logs.</div>
                      </div>
                    </Link>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/admin/subjects"
                        className="p-3 text-center rounded-xl bg-slate-950/45 border border-slate-850 hover:bg-slate-900 hover:text-indigo-400 text-[10px] font-bold uppercase tracking-wider transition-colors"
                      >
                        Subjects
                      </Link>
                      <Link
                        href="/admin/resources"
                        className="p-3 text-center rounded-xl bg-slate-950/45 border border-slate-850 hover:bg-slate-900 hover:text-indigo-400 text-[10px] font-bold uppercase tracking-wider transition-colors"
                      >
                        Resources
                      </Link>
                      <Link
                        href="/admin/juniors"
                        className="p-3 text-center rounded-xl bg-slate-950/45 border border-slate-850 hover:bg-slate-900 hover:text-indigo-400 text-[10px] font-bold uppercase tracking-wider transition-colors"
                      >
                        Juniors
                      </Link>
                      <Link
                        href="/admin/admins"
                        className="p-3 text-center rounded-xl bg-slate-950/45 border border-slate-850 hover:bg-slate-900 hover:text-indigo-400 text-[10px] font-bold uppercase tracking-wider transition-colors"
                      >
                        Admins
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Menu Footer (SESSION) */}
            <div className="border-t border-slate-800 pt-4 mt-auto flex items-center justify-between relative z-10">
              <span className="text-[9px] font-mono text-slate-500 tracking-wider">
                IT_CLASS_NODE // V0.1
              </span>
              
              {!loading && user ? (
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-rose-500 hover:text-rose-400 transition-colors uppercase tracking-wider cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
                  </svg>
                  Logout
                </button>
              ) : (
                <div className="flex gap-3">
                  <Link
                    href="/login"
                    className="text-[10px] font-bold text-slate-400 hover:text-indigo-400 transition-colors uppercase tracking-wider"
                  >
                    Login
                  </Link>
                  <span className="text-slate-700 font-bold">|</span>
                  <Link
                    href="/register"
                    className="text-[10px] font-bold text-slate-400 hover:text-indigo-400 transition-colors uppercase tracking-wider"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
