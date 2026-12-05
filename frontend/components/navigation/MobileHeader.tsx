'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { getUserInitials } from '../../lib/resourceMeta';

interface MobileHeaderProps {
  onOpenSearch: () => void;
}

export default function MobileHeader({ onOpenSearch }: MobileHeaderProps) {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sheetOpen]);

  const handleLogout = async () => {
    setSheetOpen(false);
    await logout();
    router.push('/');
  };

  return (
    <>
      <header className="md:hidden sticky top-0 z-40 h-14 bg-[#090d16]/92 backdrop-blur-md border-b border-slate-800/80 px-3.5 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-mono text-[11px] font-bold shrink-0">
            IT
          </span>
          <span className="text-sm font-bold tracking-tight text-slate-50 truncate">
            IT Resource Portal
          </span>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search subjects and resources"
            className="w-10 h-10 rounded-xl bg-[#0f1623] border border-slate-800/80 flex items-center justify-center text-slate-300 active:scale-95 transition-transform cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-label="Open account menu"
            aria-expanded={sheetOpen}
            className="w-10 h-10 rounded-xl bg-[#0f1623] border border-slate-800/80 flex items-center justify-center text-slate-300 active:scale-95 transition-transform cursor-pointer"
          >
            {!loading && user ? (
              <span className="w-7 h-7 rounded-lg bg-indigo-600/20 border border-indigo-500/35 text-indigo-300 font-mono text-[11px] font-bold flex items-center justify-center">
                {getUserInitials(user.name)}
              </span>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* Compact Mobile Account Bottom Sheet */}
      {sheetOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Account menu"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl bg-[#0f1623] border-t border-slate-800 p-4 pb-6 pb-safe space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto mb-1" />

            {!loading && user ? (
              <>
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/35 text-indigo-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {getUserInitials(user.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-100 truncate">
                        {user.name || 'Portal User'}
                      </p>
                      <p className="text-xs font-mono text-slate-400 truncate">
                        {user.gsuiteEmail || user.email}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/25 text-[10px] font-mono font-semibold text-indigo-300 shrink-0">
                    {user.role}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {user.role === 'JUNIOR' && (
                    <Link
                      href="/profile"
                      onClick={() => setSheetOpen(false)}
                      className="min-h-[44px] px-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-sm font-medium text-slate-200"
                    >
                      <span>Profile & Settings</span>
                      <span className="text-slate-500">→</span>
                    </Link>
                  )}
                  {user.role === 'ADMIN' && (
                    <>
                      <Link
                        href="/admin"
                        onClick={() => setSheetOpen(false)}
                        className="min-h-[44px] px-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-sm font-medium text-slate-200"
                      >
                        <span>Admin Dashboard</span>
                        <span className="text-slate-500">→</span>
                      </Link>
                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          href="/admin/subjects"
                          onClick={() => setSheetOpen(false)}
                          className="min-h-[42px] px-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-xs font-medium text-slate-300"
                        >
                          Subjects CMS
                        </Link>
                        <Link
                          href="/admin/resources"
                          onClick={() => setSheetOpen(false)}
                          className="min-h-[42px] px-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-xs font-medium text-slate-300"
                        >
                          Resources CMS
                        </Link>
                        <Link
                          href="/admin/juniors"
                          onClick={() => setSheetOpen(false)}
                          className="min-h-[42px] px-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-xs font-medium text-slate-300"
                        >
                          Juniors
                        </Link>
                        <Link
                          href="/admin/admins"
                          onClick={() => setSheetOpen(false)}
                          className="min-h-[42px] px-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-xs font-medium text-slate-300"
                        >
                          Operators
                        </Link>
                      </div>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="min-h-[44px] px-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-sm font-semibold text-rose-400 cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <div className="pb-2 border-b border-slate-800">
                  <p className="text-sm font-semibold text-slate-100">Student Account</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Sign in to manage your IT&apos;30 profile or access admin tools.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/login"
                    onClick={() => setSheetOpen(false)}
                    className="min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-semibold flex items-center justify-center"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setSheetOpen(false)}
                    className="min-h-[44px] rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-sm font-semibold flex items-center justify-center"
                  >
                    Register
                  </Link>
                </div>
                <Link
                  href="/admin/login"
                  onClick={() => setSheetOpen(false)}
                  className="min-h-[40px] rounded-xl bg-slate-950 border border-slate-800/70 text-xs font-medium text-slate-400 flex items-center justify-center"
                >
                  Admin CMS Sign in
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
