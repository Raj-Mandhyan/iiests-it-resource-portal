'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading: loadingAuth, logout } = useAuth();

  const isAdmin = Boolean(user && user.role === 'ADMIN');

  useEffect(() => {
    if (pathname === '/admin/login' || loadingAuth) return;

    if (!user) {
      router.replace('/admin/login');
    } else if (user.role !== 'ADMIN') {
      router.replace('/');
    }
  }, [pathname, loadingAuth, user, router]);

  const handleLogout = async () => {
    const ok = await logout();
    if (ok) {
      router.push('/admin/login');
    }
  };

  const navItems = [
    { label: 'Overview', href: '/admin' },
    { label: 'Subjects', href: '/admin/subjects' },
    { label: 'Resources', href: '/admin/resources' },
    { label: 'Juniors', href: '/admin/juniors' },
    { label: 'Operators', href: '/admin/admins' },
  ];

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  if (loadingAuth || !isAdmin) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3">
        <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-400">Verifying administrator session...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row w-full max-w-7xl mx-auto">
      {/* MOBILE HORIZONTAL ADMIN SUB-NAV */}
      <div className="md:hidden sticky top-14 z-20 bg-[#090d16]/95 backdrop-blur-md border-b border-slate-800/80 px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`shrink-0 h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[#0f1623] border border-slate-800 text-slate-300'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex w-60 shrink-0 border-r border-slate-800/80 bg-[#0b101c]/70 flex-col justify-between p-4 sticky top-16 h-[calc(100dvh-4rem)]">
        <div className="space-y-6">
          <div className="px-3 pt-1">
            <p className="text-[11px] font-mono font-semibold text-indigo-400 uppercase tracking-wider">
              Admin CMS
            </p>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {user?.gsuiteEmail || user?.email}
            </p>
          </div>

          <nav aria-label="Admin navigation" className="space-y-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-slate-800/80">
          <Link
            href="/"
            className="w-full h-9 px-3 rounded-xl bg-[#0f1623] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 flex items-center justify-center transition-colors"
          >
            ← Student Portal
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-9 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-400 transition-colors cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* MAIN ADMIN WORKSPACE */}
      <div className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-8 py-4 md:py-8">
        {children}
      </div>
    </div>
  );
}
