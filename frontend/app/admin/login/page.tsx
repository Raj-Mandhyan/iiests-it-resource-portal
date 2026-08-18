'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../lib/api';
import Link from 'next/link';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check if already authenticated on mount
  useEffect(() => {
    const checkSession = async () => {
      const res = await api.getMe();
      if (res.success && res.data) {
        router.push('/admin');
      }
    };
    checkSession();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in all fields.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await api.login(email, password);
      if (res.success) {
        router.push('/admin');
      } else {
        setError(res.message || 'Invalid email or password.');
      }
    } catch (err: any) {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 bg-slate-955 bg-slate-950 transition-colors duration-300 min-h-[calc(100vh-4rem)] bg-tech-dots relative overflow-hidden text-left">
      {/* Background radial glows */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg h-96 opacity-10 pointer-events-none">
        <div className="absolute inset-0 rounded-full bg-indigo-500 blur-[80px]" />
      </div>

      <div className="w-full max-w-md bg-slate-900 border border-slate-800 shadow-xl rounded-2xl p-8 space-y-8 relative z-10 tech-clip">
        
        {/* Title */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-950/20 text-red-400 text-[9px] font-mono font-bold rounded-md uppercase tracking-widest border border-red-900/30">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            SECURE_AUTHORIZATION_REQUIRED
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white uppercase mt-4">
            CMS ADMIN TERMINAL
          </h1>
          <p className="text-xs text-slate-400 font-medium">
            Sign in with administrative credentials to manage catalog records.
          </p>
        </div>

        {/* Error message */}
        {error && (
          <div className="p-3.5 bg-rose-950/20 border border-rose-900/30 rounded-xl text-xs font-bold text-rose-400 text-center animate-shake uppercase tracking-wide">
            ⚠️ AUTH_FAILURE: {error}
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest"
            >
              Operator Email
            </label>
            <input
              id="email"
              type="email"
              required
              disabled={loading}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@portal.ac"
              className="w-full px-4 py-3 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest"
            >
              Security Key
            </label>
            <input
              id="password"
              type="password"
              required
              disabled={loading}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            />
          </div>

          <button
            id="login-btn"
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center py-3 px-4 bg-indigo-650 hover:bg-indigo-600 text-white font-bold rounded-xl shadow-md transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:scale-100 cursor-pointer text-xs uppercase tracking-wider border border-indigo-700/25 mt-6"
          >
            {loading ? (
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Executing handshake...</span>
              </div>
            ) : (
              'Establish Connection'
            )}
          </button>
        </form>

        <div className="text-center pt-2">
          <Link
            href="/"
            className="text-[10px] font-mono font-bold text-slate-400 hover:text-indigo-400 transition-colors uppercase tracking-wider"
          >
            ← Student Terminal
          </Link>
        </div>
      </div>
    </div>
  );
}
