'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { api } from '../../lib/api';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [adminUser, setAdminUser] = useState<{ id: string; gsuiteEmail: string; email: string; role: string } | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    // If we are on the login page, skip authentication checks
    if (pathname === '/admin/login') {
      setLoadingAuth(false);
      return;
    }

    const checkAuth = async () => {
      try {
        const res = await api.getMe();
        if (res.success && res.data) {
          setAdminUser(res.data);
          setLoadingAuth(false);
        } else {
          router.push('/admin/login');
        }
      } catch (err) {
        router.push('/admin/login');
      }
    };

    checkAuth();
  }, [pathname, router]);

  const handleLogout = async () => {
    try {
      const res = await api.logout();
      if (res.success) {
        setAdminUser(null);
        router.push('/admin/login');
      } else {
        alert(res.message || 'Logout failed.');
      }
    } catch (err) {
      alert('An error occurred during logout.');
    }
  };

  const navItems = [
    { label: 'Overview', href: '/admin' },
    { label: 'Manage Subjects', href: '/admin/subjects' },
    { label: 'Manage Resources', href: '/admin/resources' },
    { label: 'Manage Admins', href: '/admin/admins' },
    { label: 'Manage Juniors', href: '/admin/juniors' },
  ];

  // If currently on login page, render the page content directly
  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  // Display verification loading spinner
  if (loadingAuth) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-900 transition-colors">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-3 font-semibold">Verifying administrator session...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-white dark:bg-slate-900 border-b md:border-b-0 md:border-r border-slate-200/60 dark:border-slate-850 flex flex-col shrink-0 relative z-20">
        <div className="p-6 border-b border-slate-200/60 dark:border-slate-850 hidden md:block">
          <div className="flex flex-col">
            <span className="text-sm font-black tracking-widest text-indigo-650 dark:text-indigo-400 uppercase font-mono">
              CTRL_CENTER
            </span>
            <span className="text-[9px] text-slate-400 dark:text-slate-500 font-semibold uppercase tracking-wider mt-1">
              IT Catalog Manager v1.0
            </span>
          </div>
        </div>

        {/* Sidebar Nav Items */}
        <nav className="flex-1 p-4 space-y-1.5 flex md:flex-col flex-row overflow-x-auto md:overflow-x-visible">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`w-full flex items-center px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-200 whitespace-nowrap md:whitespace-normal ${
                  isActive
                    ? 'bg-indigo-650 dark:bg-indigo-600 text-white shadow-md shadow-indigo-500/10'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-850 hover:text-indigo-650 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Email & Sign Out Section (responsive layout) */}
        <div className="p-4 border-t border-slate-200/60 dark:border-slate-850 flex md:flex-col flex-row items-center md:items-stretch justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/40 md:bg-transparent">
          {adminUser && (
            <div className="text-left text-xs text-slate-550 dark:text-slate-400 truncate max-w-[200px] md:max-w-none space-y-1">
              <span className="hidden md:block font-bold text-[8px] uppercase tracking-widest text-slate-400 dark:text-slate-500">OPERATOR_ID</span>
              <span className="font-semibold truncate block text-[10px] md:text-xs text-slate-800 dark:text-slate-350">{adminUser.gsuiteEmail || adminUser.email}</span>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 px-3 py-1.5 md:py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-900/35 text-rose-650 dark:text-rose-400 text-[10px] font-bold uppercase tracking-wider rounded-lg border border-rose-250/50 dark:border-rose-900/40 transition-all active:scale-95 cursor-pointer whitespace-nowrap"
          >
            Exit Session
          </button>
        </div>

        {/* Exit back link */}
        <div className="p-4 border-t border-slate-200/60 dark:border-slate-850 hidden md:block">
          <Link
            href="/"
            className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-850 text-slate-650 dark:text-slate-300 text-[10px] font-bold uppercase tracking-wider rounded-xl transition-all border border-slate-200/60 dark:border-slate-800"
          >
            ← Student Portal
          </Link>
        </div>
      </aside>

      {/* Main Administrative content workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-50 dark:bg-slate-950 relative z-10">
        <main className="flex-1 p-6 sm:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
