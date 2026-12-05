'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../lib/api';
import { Resource, PaginationMeta } from '../../types';
import { RESOURCE_TYPES } from '../../lib/resourceMeta';
import ResourceCard from '../../components/ResourceCard';

const RESOURCES_PAGE_SIZE = 20;

function ResourcesExplorerContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialType = searchParams.get('type') || 'all';
  const initialSemester = searchParams.get('semester');
  const initialSearch = searchParams.get('search') || '';
  const initialPage = parseInt(searchParams.get('page') || '1', 10);

  const [resources, setResources] = useState<Resource[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState<number>(isNaN(initialPage) || initialPage < 1 ? 1 : initialPage);
  const [retryTick, setRetryTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<string>(initialType);
  const [semesterFilter, setSemesterFilter] = useState<number | 'all'>(
    initialSemester ? parseInt(initialSemester, 10) || 'all' : 'all'
  );
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);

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
    if (typeFilter !== 'all') params.append('type', typeFilter);
    if (semesterFilter !== 'all') params.append('semester', String(semesterFilter));
    if (debouncedSearch.trim() !== '') params.append('search', debouncedSearch.trim());
    if (page > 1) params.append('page', String(page));

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    router.replace(`/resources${queryStr}`, { scroll: false });

    const controller = new AbortController();

    const fetchResources = async () => {
      setLoading(true);
      setError(null);

      try {
        const res = await api.getResources(
          {
            type: typeFilter === 'all' ? undefined : typeFilter,
            semester: semesterFilter === 'all' ? undefined : semesterFilter,
            search: debouncedSearch,
            page,
            limit: RESOURCES_PAGE_SIZE,
          },
          controller.signal
        );

        if (controller.signal.aborted) return;

        if (res.success) {
          setResources(res.data || []);
          setPagination(res.pagination || null);
        } else {
          setResources([]);
          setPagination(null);
          setError(res.message || 'Unable to load resources.');
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) return;
        setResources([]);
        setPagination(null);
        setError('Unable to load resources.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchResources();
    return () => controller.abort();
  }, [typeFilter, semesterFilter, debouncedSearch, page, retryTick, router]);

  const handleClearFilters = () => {
    setTypeFilter('all');
    setSemesterFilter('all');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const totalCount = pagination?.total ?? resources.length;

  return (
    <div className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 md:py-10">
      {/* MOBILE COMPACT STICKY FILTER HEADER */}
      <div className="md:hidden sticky top-14 z-20 -mx-3.5 px-3.5 py-2.5 bg-[#090d16]/95 backdrop-blur-md border-b border-slate-800/80 space-y-2.5 mb-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-bold text-slate-50">Resources</h1>
          <span className="text-xs font-mono text-slate-400">
            {loading ? '...' : `${totalCount} files`}
          </span>
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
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
              placeholder="Search notes, labs, papers..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0f1623] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <select
            aria-label="Filter by semester"
            value={semesterFilter}
            onChange={(e) => {
              const v = e.target.value;
              setSemesterFilter(v === 'all' ? 'all' : parseInt(v, 10));
              setPage(1);
            }}
            className="h-10 px-2.5 rounded-xl bg-[#0f1623] border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">All Sem</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s}>
                Sem {s}
              </option>
            ))}
          </select>
        </div>

        {/* Horizontal Category Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => {
              setTypeFilter('all');
              setPage(1);
            }}
            className={`shrink-0 h-8 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
              typeFilter === 'all'
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-[#0f1623] text-slate-300 border-slate-800'
            }`}
          >
            All Types
          </button>
          {RESOURCE_TYPES.map((rt) => (
            <button
              key={rt.key}
              type="button"
              onClick={() => {
                setTypeFilter(rt.key);
                setPage(1);
              }}
              className={`shrink-0 h-8 px-3 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                typeFilter === rt.key
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-[#0f1623] text-slate-300 border-slate-800'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${rt.dotClass}`} />
              {rt.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* DESKTOP HEADER */}
      <div className="hidden md:flex items-end justify-between gap-4 pb-6 mb-8 border-b border-slate-800/80">
        <div>
          <p className="text-xs font-mono font-medium text-indigo-400 uppercase tracking-wider">
            Document Library
          </p>
          <h1 className="text-3xl font-bold text-slate-50 tracking-tight mt-1">
            Resource Explorer
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Search and filter lecture notes, syllabi, lab manuals, and previous year question papers.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-3 py-1.5 rounded-lg bg-[#0f1623] border border-slate-800 text-xs font-mono text-slate-300">
            {loading ? 'Loading...' : `${totalCount} ${totalCount === 1 ? 'material' : 'materials'}`}
          </span>
          <Link
            href="/subjects"
            className="h-9 px-3.5 inline-flex items-center rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition-colors"
          >
            Subjects Index →
          </Link>
        </div>
      </div>

      {/* DESKTOP TWO-COLUMN LAYOUT */}
      <div className="md:grid md:grid-cols-[240px_1fr] lg:grid-cols-[260px_1fr] md:gap-8 items-start">
        <aside className="hidden md:block sticky top-24 space-y-5 rounded-2xl bg-[#0f1623] border border-slate-800/80 p-4">
          <div className="space-y-2">
            <label htmlFor="desktop-resource-search" className="text-xs font-medium text-slate-300 block">
              Search Resources
            </label>
            <input
              id="desktop-resource-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Title or topic..."
              className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-300">Category</p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setPage(1);
                }}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  typeFilter === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                }`}
              >
                All Categories
              </button>
              {RESOURCE_TYPES.map((rt) => (
                <button
                  key={rt.key}
                  type="button"
                  onClick={() => {
                    setTypeFilter(rt.key);
                    setPage(1);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${
                    typeFilter === rt.key
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${rt.dotClass}`} />
                  <span>{rt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="desktop-sem-select" className="text-xs font-medium text-slate-300 block">
              Semester
            </label>
            <select
              id="desktop-sem-select"
              value={semesterFilter}
              onChange={(e) => {
                const v = e.target.value;
                setSemesterFilter(v === 'all' ? 'all' : parseInt(v, 10));
                setPage(1);
              }}
              className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="all">All Semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>
                  Semester {s}
                </option>
              ))}
            </select>
          </div>

          {(typeFilter !== 'all' || semesterFilter !== 'all' || searchInput.trim() !== '') && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="w-full py-2 rounded-lg border border-slate-800 hover:bg-slate-800/60 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </aside>

        <div className="min-w-0 space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-20 md:h-44 rounded-xl md:rounded-2xl bg-[#0f1623] border border-slate-800/80 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-rose-500/8 border border-rose-500/25 p-6 text-center max-w-md mx-auto space-y-3">
              <p className="text-sm text-rose-300">{error}</p>
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : resources.length === 0 ? (
            <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-10 text-center space-y-3">
              <p className="text-base font-semibold text-slate-100">No resources match your filters</p>
              <p className="text-xs text-slate-400">
                Try clearing a category or semester filter to see more materials.
              </p>
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-[40px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Compact Cards */}
              <div className="md:hidden space-y-2">
                {resources.map((resource) => (
                  <ResourceCard
                    key={resource.id}
                    resource={resource}
                    variant="compact"
                    showSubject
                  />
                ))}
              </div>

              {/* Desktop Spacious Resource Grid */}
              <div className="hidden md:grid md:grid-cols-2 gap-4">
                {resources.map((resource) => (
                  <ResourceCard key={resource.id} resource={resource} showSubject />
                ))}
              </div>
            </>
          )}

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

export default function ResourcesPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-12 flex-1 w-full flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ResourcesExplorerContent />
    </Suspense>
  );
}
