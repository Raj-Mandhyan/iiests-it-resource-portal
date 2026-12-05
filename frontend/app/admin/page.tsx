'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { api } from '../../lib/api';
import { RESOURCE_TYPES } from '../../lib/resourceMeta';

export default function AdminDashboard() {
  const [stats, setStats] = useState<{
    subjectsCount: number;
    resourcesCount: number;
    typeCounts: Record<string, number>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await api.getStats();
    if (res.success && res.data) {
      setStats(res.data);
    } else {
      setError(res.message || 'Failed to fetch portal stats.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchStats();
    });
    return () => cancelAnimationFrame(id);
  }, [fetchStats]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded-lg bg-slate-800/60 animate-pulse" />
        <div className="grid grid-cols-2 gap-3 md:gap-4">
          <div className="h-32 rounded-2xl bg-[#0f1623] border border-slate-800/80 animate-pulse" />
          <div className="h-32 rounded-2xl bg-[#0f1623] border border-slate-800/80 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-rose-500/8 border border-rose-500/25 p-6 text-center max-w-md mx-auto space-y-3">
        <p className="text-sm text-rose-300">{error}</p>
        <button
          type="button"
          onClick={fetchStats}
          className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { subjectsCount = 0, resourcesCount = 0, typeCounts = {} } = stats || {};

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800/80 pb-4">
        <p className="text-xs font-mono text-indigo-400 uppercase tracking-wider">Overview</p>
        <h1 className="text-xl md:text-2xl font-bold text-slate-50 tracking-tight mt-0.5">
          Admin Dashboard
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Live academic catalog counts and quick CMS navigation.
        </p>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Subjects</span>
            <span className="px-2 py-0.5 rounded bg-indigo-500/12 text-indigo-300 font-mono text-[11px]">
              8 Terms
            </span>
          </div>
          <p className="text-3xl md:text-4xl font-mono font-bold text-slate-50">{subjectsCount}</p>
          <Link
            href="/admin/subjects"
            className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 pt-3 border-t border-slate-800/70"
          >
            Manage Subjects →
          </Link>
        </div>

        <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Study Materials</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-300 font-mono text-[11px]">
              Drive Links
            </span>
          </div>
          <p className="text-3xl md:text-4xl font-mono font-bold text-slate-50">{resourcesCount}</p>
          <Link
            href="/admin/resources"
            className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 pt-3 border-t border-slate-800/70"
          >
            Manage Resources →
          </Link>
        </div>
      </div>

      {/* Breakdown by Resource Category */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-200">Breakdown by Category</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {RESOURCE_TYPES.map((rt) => (
            <div
              key={rt.key}
              className="rounded-xl bg-[#0f1623] border border-slate-800/80 p-4 space-y-2"
            >
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${rt.dotClass}`} />
                <span className="text-xs text-slate-400 truncate">{rt.shortLabel}</span>
              </div>
              <p className="text-2xl font-mono font-bold text-slate-50">
                {typeCounts[rt.key] || 0}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-slate-100">Registry &amp; Operators</h3>
          <p className="text-xs text-slate-400">
            Inspect IT&apos;30 registered juniors or manage administrator accounts.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/admin/juniors"
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center"
          >
            Juniors Registry
          </Link>
          <Link
            href="/admin/admins"
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center"
          >
            Operators
          </Link>
        </div>
      </div>
    </div>
  );
}
