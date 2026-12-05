'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { RESOURCE_TYPES } from '../lib/resourceMeta';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export default function QuickSearchModal({ open, onClose }: QuickSearchModalProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'subjects' | 'resources'>('subjects');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    const target =
      scope === 'resources'
        ? trimmed
          ? `/resources?search=${encodeURIComponent(trimmed)}`
          : '/resources'
        : trimmed
          ? `/subjects?search=${encodeURIComponent(trimmed)}`
          : '/subjects';
    onClose();
    setQuery('');
    router.push(target);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-3 sm:px-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#0f1623] border border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="p-3 border-b border-slate-800/80 space-y-2.5">
          <div className="relative flex items-center">
            <svg
              className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                scope === 'subjects'
                  ? 'Search subjects or course codes (e.g. CS8391)...'
                  : 'Search notes, syllabus, lab manuals...'
              }
              className="w-full h-11 pl-10 pr-20 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              className="absolute right-1.5 h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Search
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800/80">
              <button
                type="button"
                onClick={() => setScope('subjects')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  scope === 'subjects'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Subjects
              </button>
              <button
                type="button"
                onClick={() => setScope('resources')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  scope === 'resources'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Resources
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded-md cursor-pointer"
            >
              ESC
            </button>
          </div>
        </form>

        <div className="p-3.5 space-y-3.5">
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wider px-1">
              Quick Semesters
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                <Link
                  key={sem}
                  href={`/subjects?semester=${sem}`}
                  onClick={onClose}
                  className="py-2 rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800/70 text-center text-xs font-mono font-medium text-slate-300 hover:text-white transition-colors"
                >
                  Sem {sem}
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wider px-1">
              Resource Categories
            </p>
            <div className="flex flex-wrap gap-1.5">
              {RESOURCE_TYPES.map((rt) => (
                <Link
                  key={rt.key}
                  href={`/resources?type=${rt.key}`}
                  onClick={onClose}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-opacity hover:opacity-90 ${rt.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${rt.dotClass}`} />
                  {rt.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
