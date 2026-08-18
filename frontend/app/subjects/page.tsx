'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../lib/api';
import { Subject } from '../../types';

function SubjectsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Read initial states from URL query parameters
  const initialSemester = searchParams.get('semester');
  const initialSearch = searchParams.get('search');

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [semesterFilter, setSemesterFilter] = useState<number | 'all'>(
    initialSemester ? parseInt(initialSemester, 10) || 'all' : 'all'
  );
  
  // Real-time input query
  const [searchInput, setSearchInput] = useState<string>(initialSearch || '');
  
  // Debounced search query
  const [debouncedSearch, setDebouncedSearch] = useState<string>(initialSearch || '');

  // Debouncing effect: wait 300ms after last keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Sync state changes back to URL and fetch subjects
  useEffect(() => {
    const params = new URLSearchParams();
    if (semesterFilter !== 'all') params.append('semester', semesterFilter.toString());
    if (debouncedSearch.trim() !== '') params.append('search', debouncedSearch.trim());

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    router.replace(`/subjects${queryStr}`, { scroll: false });

    const fetchSubjects = async () => {
      setLoading(true);
      setError(null);
      const sem = semesterFilter === 'all' ? undefined : semesterFilter;
      const res = await api.getSubjects(sem, debouncedSearch);

      if (res.success) {
        setSubjects(res.data || []);
      } else {
        setSubjects([]);
        setError(res.message || 'Failed to retrieve subjects from server.');
      }
      setLoading(false);
    };

    fetchSubjects();
  }, [semesterFilter, debouncedSearch]);

  const handleClearSearch = () => {
    setSearchInput('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10 flex-1 w-full animate-fade-in">
      {/* Title & Description */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-slate-200/60 dark:border-slate-900 pb-8">
        <div className="space-y-1">
          <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
            Academic Index
          </span>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight uppercase">
            Subjects Directory
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
            Browse IT-department curriculum subjects and retrieve official reference materials.
          </p>
        </div>
      </div>

      {/* Filters and Search Bar Row */}
      <div className="flex flex-col md:flex-row gap-6 items-stretch md:items-center justify-between bg-white/40 dark:bg-slate-900/20 p-4 border border-slate-200/50 dark:border-slate-900 rounded-2xl backdrop-blur-sm">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            placeholder="Filter subjects by name or code..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/80 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/35 focus:border-indigo-650 dark:text-white transition-all font-medium"
          />
          <span className="absolute left-3.5 top-3.5 text-slate-400">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          {searchInput && (
            <button
              onClick={handleClearSearch}
              className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Clear search"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Semester selector filters */}
        <div className="flex flex-wrap gap-1.5 items-center">
          <button
            onClick={() => setSemesterFilter('all')}
            className={`px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all cursor-pointer ${
              semesterFilter === 'all'
                ? 'bg-indigo-650 dark:bg-indigo-600 text-white border-indigo-700 dark:border-indigo-550 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850'
            }`}
          >
            All Terms
          </button>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
            <button
              key={sem}
              onClick={() => setSemesterFilter(sem)}
              className={`px-3 py-2 rounded-lg text-[10px] font-mono font-bold border transition-all cursor-pointer ${
                semesterFilter === sem
                  ? 'bg-indigo-650 dark:bg-indigo-600 text-white border-indigo-700 dark:border-indigo-550 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-650 dark:text-slate-400 border-slate-200/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850'
              }`}
            >
              SEM 0{sem}
            </button>
          ))}
        </div>
      </div>

      {/* Content Rendering States */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="bg-white/40 dark:bg-slate-900/30 border border-slate-200/60 dark:border-slate-900 rounded-2xl p-6 space-y-6 animate-pulse shadow-sm tech-clip"
            >
              <div className="space-y-3">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4"></div>
                <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
              </div>
              <div className="h-6"></div>
              <div className="pt-4 border-t border-slate-200/50 dark:border-slate-900 flex justify-between items-center">
                <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/3"></div>
                <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-8 bg-rose-50/50 dark:bg-rose-950/10 border border-rose-200/60 dark:border-rose-900/50 rounded-2xl text-center max-w-md mx-auto space-y-4 shadow-sm backdrop-blur-sm tech-clip">
          <p className="text-rose-700 dark:text-rose-400 font-bold text-sm">{error}</p>
          <button
            onClick={() => setSemesterFilter(semesterFilter)}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-550 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      ) : subjects.length === 0 ? (
        <div className="p-16 text-center bg-white/40 dark:bg-slate-900/30 border border-slate-200/60 dark:border-slate-900 rounded-2xl max-w-md mx-auto shadow-sm backdrop-blur-sm tech-clip">
          <svg
            className="w-8 h-8 text-slate-350 dark:text-slate-600 mx-auto mb-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p className="text-slate-800 dark:text-slate-300 font-black text-sm uppercase tracking-wider">No subjects index matches</p>
          <p className="text-xs text-slate-450 dark:text-slate-500 mt-2 leading-relaxed">
            We couldn't retrieve any subjects matching the selected semester term or search text. Please adjust your query.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {subjects.map((subject) => (
            <Link
              key={subject.id}
              href={`/subjects/${subject.id}`}
              className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-900 rounded-2xl p-6 shadow-sm hover:shadow-md hover:border-indigo-550 dark:hover:border-indigo-500/50 transition-all duration-300 flex flex-col justify-between group relative overflow-hidden tech-clip"
            >
              {/* Card corner accent */}
              <div className="absolute top-0 right-0 w-8 h-8 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="absolute top-0 right-0 w-2 h-2 bg-indigo-500" />
                <div className="absolute top-0 right-0 w-1 h-8 bg-indigo-500/20" />
                <div className="absolute top-0 right-0 w-8 h-1 bg-indigo-500/20" />
              </div>

              <div>
                <div className="flex items-center justify-between gap-4">
                  {subject.code ? (
                    <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-[9px] font-mono font-bold rounded text-slate-500 dark:text-indigo-400 border border-slate-200/50 dark:border-slate-700/60 uppercase tracking-wider">
                      {subject.code}
                    </span>
                  ) : (
                    <span className="text-[9px] font-mono text-slate-400">PENDING_CODE</span>
                  )}
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-350 dark:bg-slate-800 group-hover:bg-indigo-500 transition-colors" />
                </div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white mt-4 tracking-tight leading-snug group-hover:text-indigo-650 dark:group-hover:text-indigo-400 transition-colors">
                  {subject.name}
                </h3>
              </div>
              <div className="mt-8 pt-4 border-t border-slate-100 dark:border-slate-850 flex items-center justify-between text-xs text-slate-550 dark:text-slate-450 font-medium">
                <span className="font-semibold text-slate-600 dark:text-slate-400">Semester 0{subject.semester}</span>
                <span className="text-[10px] font-bold text-indigo-650 dark:text-indigo-455 group-hover:translate-x-1 transition-transform uppercase tracking-wider">
                  {subject._count?.resources || 0} {subject._count?.resources === 1 ? 'Resource' : 'Resources'} →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SubjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex-1 w-full flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
      }
    >
      <SubjectsContent />
    </Suspense>
  );
}
