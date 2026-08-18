'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { api } from '../../lib/api';

export default function AdminDashboard() {
  const [stats, setStats] = useState<{
    subjectsCount: number;
    resourcesCount: number;
    typeCounts: Record<string, number>;
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = async () => {
    setLoading(true);
    setError(null);
    const res = await api.getStats();
    if (res.success && res.data) {
      setStats(res.data);
    } else {
      setError(res.message || 'Failed to fetch portal stats.');
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading admin dashboard statistics...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 rounded-xl text-center max-w-xl mx-auto space-y-4">
        <p className="text-rose-700 dark:text-rose-450 font-medium">{error}</p>
        <button
          onClick={fetchStats}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-semibold transition-colors shadow"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const { subjectsCount = 0, resourcesCount = 0, typeCounts = {} } = stats || {};

  const resourceTypesList = [
    { key: 'NOTES', label: 'Subject Notes', count: typeCounts.NOTES || 0, color: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20 dark:text-blue-400' },
    { key: 'SYLLABUS', label: 'Syllabus PDFs', count: typeCounts.SYLLABUS || 0, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 dark:text-emerald-400' },
    { key: 'LAB', label: 'Lab Materials', count: typeCounts.LAB || 0, color: 'text-purple-600 bg-purple-50 dark:bg-purple-900/20 dark:text-purple-400' },
    { key: 'QUESTION_PAPER', label: 'Exam Papers', count: typeCounts.QUESTION_PAPER || 0, color: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20 dark:text-amber-400' },
    { key: 'REFERENCE', label: 'Reference Books', count: typeCounts.REFERENCE || 0, color: 'text-rose-600 bg-rose-50 dark:bg-rose-900/20 dark:text-rose-450' },
  ];

  return (
    <div className="space-y-8 w-full flex flex-col animate-fade-in">
      {/* Title block */}
      <div className="border-b border-slate-200/60 dark:border-slate-900 pb-6">
        <span className="text-[9px] font-mono font-bold text-indigo-650 dark:text-indigo-400 uppercase tracking-widest">
          SYSTEM_METRICS
        </span>
        <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight uppercase mt-1">
          Admin Dashboard
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Review live academic database metrics and reference counts.
        </p>
      </div>

      {/* Main Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Subjects summary */}
        <div className="bg-white dark:bg-slate-900 p-6 border border-slate-200/65 dark:border-slate-850 rounded-2xl shadow-sm hover:shadow-md transition-all duration-350 relative overflow-hidden tech-clip">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">Total Subjects</span>
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-4">
            <span className="text-4xl font-mono font-black text-slate-900 dark:text-white">{subjectsCount}</span>
            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 uppercase">SUBJECTS_INDEXED</span>
          </div>
          <div className="pt-4 border-t border-slate-100 dark:border-slate-850 mt-6">
            <Link
              href="/admin/subjects"
              className="text-[10px] font-mono font-bold text-indigo-650 dark:text-indigo-400 hover:text-indigo-500 uppercase tracking-widest"
            >
              Manage Subjects Directory →
            </Link>
          </div>
        </div>

        {/* Resources summary */}
        <div className="bg-white dark:bg-slate-900 p-6 border border-slate-200/65 dark:border-slate-850 rounded-2xl shadow-sm hover:shadow-md transition-all duration-350 relative overflow-hidden tech-clip">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold text-slate-455 dark:text-slate-500 uppercase tracking-wider">Total PDF Resources</span>
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-4">
            <span className="text-4xl font-mono font-black text-slate-900 dark:text-white">{resourcesCount}</span>
            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 uppercase">DRIVE_LINKS_MAPPED</span>
          </div>
          <div className="pt-4 border-t border-slate-100 dark:border-slate-850 mt-6">
            <Link
              href="/admin/resources"
              className="text-[10px] font-mono font-bold text-indigo-650 dark:text-indigo-400 hover:text-indigo-500 uppercase tracking-widest"
            >
              Manage Resources Library →
            </Link>
          </div>
        </div>
      </div>

      {/* Break Down Stats Section */}
      <div className="space-y-4 pt-4">
        <h3 className="text-sm font-mono font-bold text-slate-905 dark:text-slate-350 tracking-wider uppercase">
          Resource Breakdown by Type
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {resourceTypesList.map((type) => (
            <div
              key={type.key}
              className="bg-white dark:bg-slate-900 p-5 border border-slate-200/70 dark:border-slate-850 rounded-2xl flex flex-col items-center sm:items-start justify-between gap-4 shadow-sm hover:shadow transition-shadow tech-clip-sm"
            >
              <div className={`p-2.5 rounded-xl ${type.color.split(' ')[1]} ${type.color.split(' ')[0]} border border-current/15 shrink-0`}>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <div className="text-center sm:text-left space-y-1">
                <p className="text-[9px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider leading-none">{type.label.split(' ')[1] || type.label}</p>
                <p className="text-2xl font-mono font-black text-slate-900 dark:text-white leading-none">{type.count}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Database/API Health Info card */}
      <section className="bg-slate-100/50 dark:bg-slate-900/20 p-6 border border-slate-200/60 dark:border-slate-900 rounded-2xl space-y-3 backdrop-blur-sm tech-clip">
        <h4 className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-455 uppercase tracking-widest">
          System Administration Info
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
          This Content Management System interacts directly with your Express REST API server running on port 5000. Data writes are immediately synchronized to your Neon PostgreSQL database instance. No PDF binaries are hosted on this server; only Google Drive shareable references are maintained.
        </p>
      </section>
    </div>
  );
}
