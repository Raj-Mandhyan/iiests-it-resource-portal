'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../lib/api';

export default function Login() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form Fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (email.trim() === '' || password.trim() === '') {
      setError('Please provide both email and password.');
      return;
    }

    setLoading(true);

    try {
      const res = await api.login(email.toLowerCase().trim(), password);
      if (res.success && res.data) {
        window.location.href = '/';
      } else {
        setError(res.message || 'Invalid email or password.');
        setLoading(false);
      }
    } catch {
      setError('Unable to contact authentication server. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 bg-slate-950 transition-colors duration-300 relative overflow-hidden bg-tech-dots min-h-[calc(100vh-4rem)]">
      {/* Background glow layers (removed large white blooms) */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md h-80 opacity-10 pointer-events-none z-0">
        <div className="absolute inset-0 rounded-full bg-indigo-500 blur-[80px]" />
      </div>

      <div className="w-full max-w-md bg-slate-900 border border-slate-800 shadow-xl rounded-3xl p-6 sm:p-8 space-y-8 relative z-10 tech-clip">
        
        {/* Terminal Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-955/40 text-indigo-400 text-[9px] font-mono font-bold rounded-md uppercase tracking-widest border border-indigo-900/30">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
            SECURE_LOGIN_TERMINAL
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white uppercase mt-4">
            Junior Login Gate
          </h1>
          <p className="text-xs text-slate-400 font-medium">
            Enter your IT Portal credentials to access resources.
          </p>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="p-3 bg-rose-955/20 border border-rose-900/30 rounded-xl text-xs font-bold text-rose-450 dark:text-rose-400 text-center animate-shake uppercase tracking-wide">
            ⚠️ AUTH_FAILURE: {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1 text-left">
            <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">
              Email Address
            </label>
            <input
              type="email"
              required
              disabled={loading}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="raj.it30@portal.ac"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div className="space-y-1 text-left">
            <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">
              Password
            </label>
            <input
              type="password"
              required
              disabled={loading}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center py-3.5 px-4 bg-indigo-650 hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-550 text-white font-bold rounded-xl shadow-md transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:scale-100 cursor-pointer text-xs uppercase tracking-wider border border-indigo-700/25 mt-6"
          >
            {loading ? (
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Establishing session...</span>
              </div>
            ) : (
              'Connect Session'
            )}
          </button>
        </form>

        <div className="flex flex-col gap-2 pt-2 border-t border-slate-800 text-center">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
            Need an account?{' '}
            <Link
              href="/register"
              className="text-indigo-400 hover:underline font-bold"
            >
              Onboard Here
            </Link>
          </p>
          <Link
            href="/admin/login"
            className="text-[9px] font-mono font-bold text-slate-500 hover:text-orange-400 transition-colors uppercase tracking-wider"
          >
            Looking for Admin Portal?
          </Link>
        </div>
      </div>
    </div>
  );
}
