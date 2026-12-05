'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { getUserInitials } from '../../lib/resourceMeta';

interface DesktopNavbarProps {
  onOpenSearch: () => void;
}

export default function DesktopNavbar({ onOpenSearch }: DesktopNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    await logout();
    router.push('/');
  };

  const navLinks = [
    { label: 'Home', href: '/', active: pathname === '/' },
    { label: 'Subjects', href: '/subjects', active: pathname.startsWith('/subjects') },
    { label: 'Resources', href: '/resources', active: pathname.startsWith('/resources') },
    ...(user?.role === 'ADMIN'
      ? [{ label: 'Admin', href: '/admin', active: pathname.startsWith('/admin') }]
      : []),
  ];

  return (
    <header className="hidden md:block sticky top-0 z-40 h-16 bg-[#090d16]/85 backdrop-blur-md border-b border-slate-800/80">
      <div className="max-w-7xl mx-auto h-full px-6 lg:px-8 flex items-center justify-between gap-6">
        {/* Left: Brand + Primary Navigation */}
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <span className="w-8 h-8 rounded-lg bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-mono text-xs font-bold group-hover:bg-indigo-600/25 transition-colors">
              IT
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-[15px] font-bold tracking-tight text-slate-50">
                IT Resource Portal
              </span>
              <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-400 border border-slate-700/60">
                B.Tech
              </span>
            </div>
          </Link>

          <nav aria-label="Primary desktop navigation" className="flex items-center gap-1">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? 'page' : undefined}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  item.active
                    ? 'bg-indigo-500/12 text-indigo-300'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Right: Quick Search + Account Actions */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center gap-2.5 h-9 px-3 rounded-lg bg-[#0f1623] hover:bg-[#161f30] border border-slate-800 hover:border-slate-700 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            aria-label="Open quick search"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <span className="hidden lg:inline">Search portal...</span>
            <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700/70 font-mono text-[10px] text-slate-400">
              ⌘K
            </kbd>
          </button>

          {loading ? (
            <div className="w-24 h-9 rounded-lg bg-slate-800/60 animate-pulse" />
          ) : user ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2.5 h-9 pl-1.5 pr-3 rounded-lg bg-[#0f1623] hover:bg-[#161f30] border border-slate-800 transition-colors cursor-pointer"
              >
                <span className="w-6 h-6 rounded-md bg-indigo-600/20 border border-indigo-500/35 text-indigo-300 font-mono text-[11px] font-bold flex items-center justify-center">
                  {getUserInitials(user.name)}
                </span>
                <span className="text-xs font-medium text-slate-200 max-w-[120px] truncate">
                  {user.name || 'Account'}
                </span>
                <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-xl bg-[#0f1623] border border-slate-800 shadow-2xl py-1.5 z-50"
                >
                  <div className="px-3.5 py-2.5 border-b border-slate-800/80">
                    <p className="text-xs font-semibold text-slate-100 truncate">
                      {user.name || 'Portal User'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                      {user.gsuiteEmail || user.email}
                    </p>
                    <span className="inline-block mt-1.5 px-2 py-0.5 rounded bg-indigo-500/12 border border-indigo-500/25 text-[10px] font-mono font-semibold text-indigo-300">
                      {user.role}
                    </span>
                  </div>

                  <div className="py-1">
                    {user.role === 'JUNIOR' && (
                      <Link
                        href="/profile"
                        onClick={() => setAccountMenuOpen(false)}
                        role="menuitem"
                        className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors"
                      >
                        My Profile & Password
                      </Link>
                    )}
                    {user.role === 'ADMIN' && (
                      <>
                        <Link
                          href="/admin"
                          onClick={() => setAccountMenuOpen(false)}
                          role="menuitem"
                          className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors"
                        >
                          Admin Dashboard
                        </Link>
                        <Link
                          href="/admin/resources"
                          onClick={() => setAccountMenuOpen(false)}
                          role="menuitem"
                          className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors"
                        >
                          Manage Resources
                        </Link>
                      </>
                    )}
                  </div>

                  <div className="border-t border-slate-800/80 pt-1">
                    <button
                      type="button"
                      onClick={handleLogout}
                      role="menuitem"
                      className="w-full text-left px-3.5 py-2 text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="h-9 px-3.5 inline-flex items-center rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="h-9 px-3.5 inline-flex items-center rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
