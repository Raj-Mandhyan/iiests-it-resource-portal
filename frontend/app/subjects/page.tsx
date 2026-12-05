'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../lib/api';
import { Subject, PaginationMeta } from '../../types';

const SUBJECTS_PAGE_SIZE = 20;

function SubjectsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialSemester = searchParams.get('semester');
  const initialSearch = searchParams.get('search');
  const initialPage = parseInt(searchParams.get('page') || '1', 10);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState<number>(isNaN(initialPage) || initialPage < 1 ? 1 : initialPage);
  const [retryTick, setRetryTick] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [semesterFilter, setSemesterFilter] = useState<number | 'all'>(
    initialSemester ? parseInt(initialSemester, 10) || 'all' : 'all'
  );
  const [searchInput, setSearchInput] = useState<string>(initialSearch || '');
  const [debouncedSearch, setDebouncedSearch] = useState<string>(initialSearch || '');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchInput) setPage(1);
        return searchInput;
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (semesterFilter !== 'all') params.append('semester', semesterFilter.toString());
    if (debouncedSearch.trim() !== '') params.append('search', debouncedSearch.trim());
    if (page > 1) params.append('page', String(page));

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    router.replace(`/subjects${queryStr}`, { scroll: false });

    const controller = new AbortController();

    const fetchSubjects = async () => {
      setLoading(true);
      setError(null);
      const sem = semesterFilter === 'all' ? undefined : semesterFilter;

      try {
        const res = await api.getSubjects(
          sem,
          debouncedSearch,
          { page, limit: SUBJECTS_PAGE_SIZE },
          controller.signal
        );

        if (controller.signal.aborted) return;

        if (res.success) {
          setSubjects(res.data || []);
          setPagination(res.pagination || null);
        } else {
          setSubjects([]);
          setPagination(null);
          setError(res.message || 'Failed to retrieve subjects from server.');
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) return;
        setSubjects([]);
        setPagination(null);
        setError('Failed to retrieve subjects from server.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchSubjects();
    return () => controller.abort();
  }, [semesterFilter, debouncedSearch, page, retryTick, router]);

  const handleSemesterChange = (sem: number | 'all') => {
    setSemesterFilter(sem);
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSemesterFilter('all');
    setPage(1);
  };

  const totalCount = pagination?.total ?? subjects.length;

  return (
    <div className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 md:py-10">
      {/* MOBILE STICKY COMPACT SEARCH + HORIZONTAL SEMESTER STRIP */}
      <div className="md:hidden sticky top-14 z-20 -mx-3.5 px-3.5 py-2.5 bg-[#090d16]/95 backdrop-blur-md border-b border-slate-800/80 space-y-2.5 mb-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-bold text-slate-50">Subjects</h1>
          <span className="text-xs font-mono text-slate-400">
            {loading ? '...' : `${totalCount} found`}
          </span>
        </div>

        <div className="relative">
          <svg
            className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Filter by subject name or code..."
            className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#0f1623] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setPage(1);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Horizontal Semester Selector Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => handleSemesterChange('all')}
            className={`shrink-0 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              semesterFilter === 'all'
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-[#0f1623] text-slate-300 border-slate-800'
            }`}
          >
            All
          </button>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
            <button
              key={sem}
              type="button"
              onClick={() => handleSemesterChange(sem)}
              className={`shrink-0 h-8 px-3 rounded-lg text-xs font-mono font-medium border transition-colors cursor-pointer ${
                semesterFilter === sem
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-[#0f1623] text-slate-300 border-slate-800'
              }`}
            >
              Sem {sem}
            </button>
          ))}
        </div>
      </div>

      {/* DESKTOP HEADER */}
      <div className="hidden md:flex items-end justify-between gap-4 pb-6 mb-8 border-b border-slate-800/80">
        <div>
          <p className="text-xs font-mono font-medium text-indigo-400 uppercase tracking-wider">
            Curriculum Index
          </p>
          <h1 className="text-3xl font-bold text-slate-50 tracking-tight mt-1">
            Subjects Directory
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Browse B.Tech IT subjects across semesters and open official study materials.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-3 py-1.5 rounded-lg bg-[#0f1623] border border-slate-800 text-xs font-mono text-slate-300">
            {loading ? 'Loading...' : `${totalCount} ${totalCount === 1 ? 'subject' : 'subjects'}`}
          </span>
          <Link
            href="/resources"
            className="h-9 px-3.5 inline-flex items-center rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition-colors"
          >
            Explore Resources →
          </Link>
        </div>
      </div>

      {/* DESKTOP TWO-COLUMN SHELL (Sticky Left Filter Sidebar + Content Grid) */}
      <div className="md:grid md:grid-cols-[240px_1fr] lg:grid-cols-[260px_1fr] md:gap-8 items-start">
        {/* Desktop Sticky Filter Sidebar */}
        <aside className="hidden md:block sticky top-24 space-y-5 rounded-2xl bg-[#0f1623] border border-slate-800/80 p-4">
          <div className="space-y-2">
            <label htmlFor="desktop-subject-search" className="text-xs font-medium text-slate-300 block">
              Search Subjects
            </label>
            <div className="relative">
              <input
                id="desktop-subject-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Name or code..."
                className="w-full h-10 pl-3 pr-8 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-300">Semester</p>
            <div className="grid grid-cols-1 gap-1">
              <button
                type="button"
                onClick={() => handleSemesterChange('all')}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center justify-between ${
                  semesterFilter === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                }`}
              >
                <span>All Semesters</span>
                <span className="font-mono text-[10px] opacity-80">1–8</span>
              </button>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                <button
                  key={sem}
                  type="button"
                  onClick={() => handleSemesterChange(sem)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center justify-between ${
                    semesterFilter === sem
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                  }`}
                >
                  <span>Semester {sem}</span>
                  <span className="font-mono text-[10px] opacity-75">S0{sem}</span>
                </button>
              ))}
            </div>
          </div>

          {(semesterFilter !== 'all' || searchInput.trim() !== '') && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="w-full py-2 rounded-lg border border-slate-800 hover:bg-slate-800/60 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </aside>

        {/* Main Subject Results */}
        <div className="min-w-0 space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-24 md:h-40 rounded-xl md:rounded-2xl bg-[#0f1623] border border-slate-800/80 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-rose-500/8 border border-rose-500/25 p-6 text-center max-w-md mx-auto space-y-3">
              <p className="text-sm font-medium text-rose-300">{error}</p>
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : subjects.length === 0 ? (
            <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-10 text-center space-y-3">
              <p className="text-base font-semibold text-slate-100">No matching subjects</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Try adjusting your semester filter or searching with a shorter course code.
              </p>
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Compact List Cards */}
              <div className="md:hidden space-y-2">
                {subjects.map((subject) => (
                  <Link
                    key={subject.id}
                    href={`/subjects/${subject.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#0f1623] active:bg-[#161f30] border border-slate-800/80 px-3.5 py-3 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[10px] font-semibold text-indigo-300">
                          {subject.code || 'SUBJ'}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          Sem {subject.semester}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-100 leading-snug line-clamp-1">
                        {subject.name}
                      </h3>
                    </div>
                    <div className="shrink-0 flex items-center gap-2">
                      <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                        {subject._count?.resources || 0}
                      </span>
                      <span className="text-slate-500 text-sm">→</span>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Desktop Spacious Multi-Column Cards */}
              <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {subjects.map((subject) => (
                  <Link
                    key={subject.id}
                    href={`/subjects/${subject.id}`}
                    className="group rounded-2xl bg-[#0f1623] hover:bg-[#141d2e] border border-slate-800/80 hover:border-indigo-500/45 p-5 transition-all duration-200 flex flex-col justify-between min-h-[164px]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 font-mono text-[11px] font-medium text-indigo-300">
                          {subject.code || 'CODE PENDING'}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          Sem 0{subject.semester}
                        </span>
                      </div>
                      <h3 className="text-[15px] font-semibold text-slate-100 group-hover:text-white mt-3.5 leading-snug line-clamp-2">
                        {subject.name}
                      </h3>
                    </div>

                    <div className="mt-6 pt-3.5 border-t border-slate-800/70 flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        {subject._count?.resources || 0}{' '}
                        {subject._count?.resources === 1 ? 'material' : 'materials'}
                      </span>
                      <span className="font-medium text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                        Open →
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}

          {/* Pagination */}
          {!loading && !error && pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-800/80 text-xs">
              <span className="font-mono text-slate-400">
                Page {pagination.page ?? page} / {pagination.totalPages} ({pagination.total})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={(pagination.page ?? page) <= 1}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0f1623] border border-slate-800 text-slate-200 font-medium disabled:opacity-40 cursor-pointer"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!pagination.hasMore}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0f1623] border border-slate-800 text-slate-200 font-medium disabled:opacity-40 cursor-pointer"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SubjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-12 flex-1 w-full flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <SubjectsContent />
    </Suspense>
  );
}
