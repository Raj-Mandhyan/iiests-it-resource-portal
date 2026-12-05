'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { RESOURCE_TYPES } from '../../lib/resourceMeta';
import ResourceCard from '../ResourceCard';
import { HomeSharedProps } from './DesktopHome';

const SECTIONS = [
  { id: 'home', label: 'Home' },
  { id: 'semesters', label: 'Semesters' },
  { id: 'resources', label: 'Resources' },
  { id: 'portal', label: 'Portal' },
] as const;

export default function MobileHomeDeck({
  loading,
  error,
  semesterSubjectsCount,
  semesterResourcesCount,
  totalSubjects,
  totalResources,
  recentResources,
  onRetry,
}: HomeSharedProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [activeIndex, setActiveIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'subjects' | 'resources'>('subjects');

  // Touch gesture tracking (strict horizontal-dominance threshold to prevent accidental switches)
  const touchStartRef = useRef<{ x: number; y: number; ignored: boolean } | null>(null);
  const deckContainerRef = useRef<HTMLDivElement | null>(null);

  const goToIndex = useCallback((nextIndex: number) => {
    const clamped = Math.max(0, Math.min(SECTIONS.length - 1, nextIndex));
    setActiveIndex(clamped);
    if (typeof window !== 'undefined') {
      const hash = `#${SECTIONS[clamped].id}`;
      if (window.location.hash !== hash) {
        window.history.replaceState(null, '', hash);
      }
      // Reset scroll cleanly to top of slide so content starts cleanly in view
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Read initial URL hash on mount (e.g., /#semesters)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawHash = window.location.hash.replace('#', '');
    const found = SECTIONS.findIndex((s) => s.id === rawHash);
    if (found > 0) {
      const id = requestAnimationFrame(() => setActiveIndex(found));
      return () => cancelAnimationFrame(id);
    }
  }, []);

  // Keyboard navigation (ArrowLeft / ArrowRight when not typing in an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        goToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        goToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, goToIndex]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement | null;
    const ignored = Boolean(
      target?.closest('input, textarea, select, [data-no-swipe="true"]')
    );
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, ignored };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.ignored) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    // Require intentional horizontal swipe (dx > 48px and clearly more horizontal than vertical)
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0 && activeIndex < SECTIONS.length - 1) {
        goToIndex(activeIndex + 1);
      } else if (dx > 0 && activeIndex > 0) {
        goToIndex(activeIndex - 1);
      }
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (searchScope === 'resources') {
      router.push(q ? `/resources?search=${encodeURIComponent(q)}` : '/resources');
    } else {
      router.push(q ? `/subjects?search=${encodeURIComponent(q)}` : '/subjects');
    }
  };

  const progressPercent = ((activeIndex + 1) / SECTIONS.length) * 100;

  return (
    <div className="md:hidden flex-1 flex flex-col">
      {/* Sticky Mobile Horizontal Section Controller */}
      <div className="sticky top-14 z-30 bg-[#090d16]/95 backdrop-blur-md border-b border-slate-800/80">
        <div className="px-2.5 py-2 flex items-center justify-between gap-1.5">
          {/* Visible Previous Arrow */}
          <button
            type="button"
            onClick={() => goToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Previous section"
            className="w-9 h-9 rounded-lg bg-[#0f1623] border border-slate-800 flex items-center justify-center text-slate-200 disabled:opacity-30 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>

          {/* Tappable Section Pills (Direct non-swipe access to every section) */}
          <div
            role="tablist"
            aria-label="Homepage sections"
            data-no-swipe="true"
            className="flex-1 flex items-center justify-center gap-1 overflow-x-auto no-scrollbar"
          >
            {SECTIONS.map((sec, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`mobile-panel-${sec.id}`}
                  onClick={() => goToIndex(idx)}
                  className={`px-2.5 h-8 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>

          {/* Visible Next Arrow */}
          <button
            type="button"
            onClick={() => goToIndex(activeIndex + 1)}
            disabled={activeIndex === SECTIONS.length - 1}
            aria-label="Next section"
            className="w-9 h-9 rounded-lg bg-[#0f1623] border border-slate-800 flex items-center justify-center text-slate-200 disabled:opacity-30 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        </div>

        {/* Compact Progress Indicator */}
        <div className="h-0.5 w-full bg-slate-800/80 overflow-hidden">
          <div
            className="h-full bg-indigo-500 transition-all duration-300 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <span className="sr-only" aria-live="polite">
          Showing section {activeIndex + 1} of {SECTIONS.length}: {SECTIONS[activeIndex].label}
        </span>
      </div>

      {/* Horizontal Sliding Viewport */}
      <div
        ref={deckContainerRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 overflow-x-hidden w-full"
      >
        <div
          className="flex transition-transform duration-300 ease-out will-change-transform items-start"
          style={{ transform: `translate3d(-${activeIndex * 100}%, 0, 0)` }}
        >
          {/* SLIDE 0: COMPACT HOME / OVERVIEW */}
          <section
            id="mobile-panel-home"
            role="tabpanel"
            aria-hidden={activeIndex !== 0}
            className="w-full shrink-0 px-3.5 pt-5 pb-6 space-y-4"
          >
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/12 border border-indigo-500/25 text-indigo-300 text-[11px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                IT Department Archive
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50 leading-tight">
                Notes, labs &amp; papers, <span className="text-indigo-400">ready in one tap.</span>
              </h1>
              <p className="text-[13px] text-slate-400 leading-relaxed">
                Curated B.Tech IT curriculum resources across all 8 semesters.
              </p>
            </div>

            {/* Compact Search Widget */}
            <form
              onSubmit={handleSearchSubmit}
              className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-2.5 space-y-2"
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSearchScope('subjects')}
                  className={`flex-1 h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    searchScope === 'subjects'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-950 text-slate-400 border border-slate-800/70'
                  }`}
                >
                  Subjects
                </button>
                <button
                  type="button"
                  onClick={() => setSearchScope('resources')}
                  className={`flex-1 h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    searchScope === 'resources'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-950 text-slate-400 border border-slate-800/70'
                  }`}
                >
                  Resources
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    searchScope === 'subjects'
                      ? 'Subject or code (e.g. CS8391)...'
                      : 'Search notes, syllabus, labs...'
                  }
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="h-11 px-4 rounded-xl bg-indigo-600 active:bg-indigo-500 text-white text-sm font-semibold shrink-0 cursor-pointer"
                >
                  Go
                </button>
              </div>
            </form>

            {/* Compact 3-Column Metrics */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#0f1623] border border-slate-800/80 px-3 py-2.5 text-center">
                <p className="font-mono text-lg font-bold text-slate-50">
                  {loading ? '—' : totalSubjects}
                </p>
                <p className="text-[11px] text-slate-400">Subjects</p>
              </div>
              <div className="rounded-xl bg-[#0f1623] border border-slate-800/80 px-3 py-2.5 text-center">
                <p className="font-mono text-lg font-bold text-slate-50">
                  {loading ? '—' : totalResources}
                </p>
                <p className="text-[11px] text-slate-400">Materials</p>
              </div>
              <div className="rounded-xl bg-[#0f1623] border border-slate-800/80 px-3 py-2.5 text-center">
                <p className="font-mono text-lg font-bold text-slate-50">08</p>
                <p className="text-[11px] text-slate-400">Semesters</p>
              </div>
            </div>

            {/* Direct Shortcuts */}
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/subjects"
                className="min-h-[44px] rounded-xl bg-indigo-600 active:bg-indigo-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                Browse Subjects
              </Link>
              <Link
                href="/resources"
                className="min-h-[44px] rounded-xl bg-[#0f1623] border border-slate-800 text-slate-200 text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                All Resources
              </Link>
            </div>

            {/* Clear Next-Section Affordance */}
            <button
              type="button"
              onClick={() => goToIndex(1)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#0f1623] border border-indigo-500/30 flex items-center justify-between text-xs font-semibold text-indigo-300 active:bg-slate-900 cursor-pointer"
            >
              <span>Swipe or tap for 8 Academic Semesters</span>
              <span className="inline-flex items-center gap-1 font-mono text-indigo-400">
                1/4 →
              </span>
            </button>
          </section>

          {/* SLIDE 1: COMPACT 8-SEMESTER GRID */}
          <section
            id="mobile-panel-semesters"
            role="tabpanel"
            aria-hidden={activeIndex !== 1}
            className="w-full shrink-0 px-3.5 pt-4 pb-6 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-50">Academic Semesters</h2>
                <p className="text-xs text-slate-400">Tap a semester to view its subjects</p>
              </div>
              <Link
                href="/subjects"
                className="text-xs font-semibold text-indigo-400 px-2 py-1"
              >
                All →
              </Link>
            </div>

            {error ? (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-center space-y-2.5">
                <p className="text-xs text-rose-300">{error}</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
                  const subCount = semesterSubjectsCount[sem - 1];
                  const resCount = semesterResourcesCount[sem - 1];
                  return (
                    <Link
                      key={sem}
                      href={`/subjects?semester=${sem}`}
                      className="rounded-xl bg-[#0f1623] active:bg-[#161f30] border border-slate-800/80 active:border-indigo-500/45 p-3.5 flex flex-col justify-between min-h-[88px] transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono font-semibold text-indigo-400">
                          SEM 0{sem}
                        </span>
                        <span className="text-xs text-slate-500">→</span>
                      </div>
                      <div className="mt-2">
                        <p className="text-sm font-semibold text-slate-100">
                          Semester {sem}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {loading ? 'Loading...' : `${subCount} subj · ${resCount} files`}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => goToIndex(2)}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#0f1623] border border-indigo-500/30 flex items-center justify-between text-xs font-semibold text-indigo-300 cursor-pointer"
            >
              <span>Next: Categories &amp; Latest Materials</span>
              <span className="font-mono text-indigo-400">2/4 →</span>
            </button>
          </section>

          {/* SLIDE 2: RESOURCE CATEGORIES & LATEST MATERIALS */}
          <section
            id="mobile-panel-resources"
            role="tabpanel"
            aria-hidden={activeIndex !== 2}
            className="w-full shrink-0 px-3.5 pt-4 pb-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-50">Resource Hub</h2>
                <p className="text-xs text-slate-400">Jump by type or open recent files</p>
              </div>
              <Link
                href="/resources"
                className="text-xs font-semibold text-indigo-400 px-2 py-1"
              >
                Explore →
              </Link>
            </div>

            {/* Horizontal Quick Category Chips */}
            <div data-no-swipe="true" className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {RESOURCE_TYPES.map((rt) => (
                <Link
                  key={rt.key}
                  href={`/resources?type=${rt.key}`}
                  className={`shrink-0 inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs font-semibold border ${rt.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${rt.dotClass}`} />
                  {rt.label}
                </Link>
              ))}
            </div>

            {/* Compact Latest Resources List */}
            <div className="space-y-2">
              <p className="text-[11px] font-mono font-semibold text-slate-400 uppercase tracking-wider">
                Latest Uploads
              </p>
              {loading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-18 rounded-xl bg-[#0f1623] border border-slate-800/80 animate-pulse" />
                  ))}
                </div>
              ) : recentResources.length === 0 ? (
                <div className="rounded-xl bg-[#0f1623] border border-slate-800/80 p-5 text-center text-xs text-slate-400">
                  No resources available yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {recentResources.slice(0, 4).map((res) => (
                    <ResourceCard
                      key={res.id}
                      resource={res}
                      variant="compact"
                      showSubject
                    />
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => goToIndex(3)}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#0f1623] border border-indigo-500/30 flex items-center justify-between text-xs font-semibold text-indigo-300 cursor-pointer"
            >
              <span>Next: Community &amp; Account</span>
              <span className="font-mono text-indigo-400">3/4 →</span>
            </button>
          </section>

          {/* SLIDE 3: COMMUNITY & PORTAL ACCESS */}
          <section
            id="mobile-panel-portal"
            role="tabpanel"
            aria-hidden={activeIndex !== 3}
            className="w-full shrink-0 px-3.5 pt-4 pb-6 space-y-4"
          >
            <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-5 text-center space-y-2.5">
              <span className="inline-block text-[11px] font-mono font-semibold text-amber-400 uppercase tracking-wider">
                IT Seniors Gateway
              </span>
              <h2 className="text-lg font-bold text-slate-50 leading-snug">
                Made with love by IT&apos;29 Seniors for{' '}
                <span className="text-amber-400">ONLY IT&apos;30 Juniors</span>.
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Hope we all get along together very well.
              </p>
            </div>

            <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">
                  {user ? `Signed in as ${user.name || 'Student'}` : 'Student & Admin Access'}
                </h3>
                {user && (
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-mono text-[10px] font-semibold">
                    {user.role}
                  </span>
                )}
              </div>

              {user ? (
                <Link
                  href={user.role === 'ADMIN' ? '/admin' : '/profile'}
                  className="w-full min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-semibold flex items-center justify-center"
                >
                  {user.role === 'ADMIN' ? 'Open Admin Dashboard' : 'Open My Profile'}
                </Link>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/login"
                      className="min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-semibold flex items-center justify-center"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/register"
                      className="min-h-[44px] rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-sm font-semibold flex items-center justify-center"
                    >
                      Register
                    </Link>
                  </div>
                  <Link
                    href="/admin/login"
                    className="w-full min-h-[40px] rounded-xl bg-slate-950 border border-slate-800/80 text-xs font-medium text-slate-400 flex items-center justify-center"
                  >
                    Admin CMS Access
                  </Link>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToIndex(0)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0f1623] border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer"
              >
                ← Back to Home
              </button>
              <span className="text-[11px] font-mono text-slate-500">
                © {new Date().getFullYear()} IT Portal
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
