'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Resource } from '../../types';
import { RESOURCE_TYPES } from '../../lib/resourceMeta';
import ScrollReveal from '../ScrollReveal';
import ResourceCard from '../ResourceCard';

export interface HomeSharedProps {
  loading: boolean;
  error: string | null;
  semesterSubjectsCount: number[];
  semesterResourcesCount: number[];
  totalSubjects: number;
  totalResources: number;
  recentResources: Resource[];
  onRetry: () => void;
}

export default function DesktopHome({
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
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'subjects' | 'resources'>('subjects');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (searchScope === 'resources') {
      router.push(q ? `/resources?search=${encodeURIComponent(q)}` : '/resources');
    } else {
      router.push(q ? `/subjects?search=${encodeURIComponent(q)}` : '/subjects');
    }
  };

  return (
    <div className="hidden md:flex flex-1 flex-col">
      {/* Above-the-fold Hero — immediate, clean, zero animation delay */}
      <section className="relative border-b border-slate-800/80 bg-hero-glow">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-16 lg:py-22">
          <div className="max-w-3xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              Information Technology Department · Academic Archive
            </div>

            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-50 leading-[1.1]">
              Academic resources,{' '}
              <span className="text-indigo-400">organized by semester.</span>
            </h1>

            <p className="text-base text-slate-400 max-w-xl mx-auto leading-relaxed">
              Curated lecture notes, official syllabi, lab manuals, and previous examination papers for B.Tech IT students — indexed and searchable in seconds.
            </p>

            {/* Unified Search Bar with Scope Switcher */}
            <form
              onSubmit={handleSearchSubmit}
              className="max-w-2xl mx-auto pt-2"
            >
              <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#0f1623] border border-slate-800 focus-within:border-indigo-500/60 focus-within:ring-2 focus-within:ring-indigo-500/15 transition-all shadow-lg shadow-black/20">
                <div className="inline-flex rounded-xl bg-slate-950 p-0.5 border border-slate-800/80 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSearchScope('subjects')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      searchScope === 'subjects'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Subjects
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchScope('resources')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      searchScope === 'resources'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Resources
                  </button>
                </div>

                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    searchScope === 'subjects'
                      ? 'Search subjects by title or code (e.g. CS8391, DBMS)...'
                      : 'Search notes, syllabus, lab manuals, exam papers...'
                  }
                  className="flex-1 min-w-0 h-10 px-2.5 bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
                />

                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  Search
                </button>
              </div>
            </form>

            {/* Actions + Compact Metrics */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/subjects"
                className="h-10 px-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sm font-medium text-slate-200 transition-colors"
              >
                Browse Subject Index
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/resources"
                className="h-10 px-5 inline-flex items-center gap-2 rounded-xl bg-transparent hover:bg-slate-900/70 border border-slate-800/80 text-sm font-medium text-slate-300 hover:text-white transition-colors"
              >
                Explore All Resources
              </Link>
            </div>

            <div className="pt-4 flex items-center justify-center gap-8 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-semibold text-slate-100">
                  {loading ? '—' : totalSubjects}
                </span>
                <span>Indexed Subjects</span>
              </div>
              <span className="w-px h-3.5 bg-slate-800" />
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-semibold text-slate-100">
                  {loading ? '—' : totalResources}
                </span>
                <span>Study Materials</span>
              </div>
              <span className="w-px h-3.5 bg-slate-800" />
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-semibold text-slate-100">08</span>
                <span>Semesters</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Progressive Reveal Section 1: Academic Semesters */}
      <ScrollReveal>
        <section className="max-w-7xl mx-auto px-6 lg:px-8 py-14 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-mono font-medium text-indigo-400 uppercase tracking-wider">
                Curriculum Modules
              </p>
              <h2 className="text-2xl font-bold text-slate-50 tracking-tight mt-1">
                Select Your Semester
              </h2>
            </div>
            <Link
              href="/subjects"
              className="text-sm font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
            >
              View full directory →
            </Link>
          </div>

          {error ? (
            <div className="rounded-2xl bg-rose-500/8 border border-rose-500/25 p-6 flex items-center justify-between gap-4">
              <p className="text-sm text-rose-300">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
                const subCount = semesterSubjectsCount[sem - 1];
                const resCount = semesterResourcesCount[sem - 1];

                return (
                  <Link
                    key={sem}
                    href={`/subjects?semester=${sem}`}
                    className="group rounded-2xl bg-[#0f1623] hover:bg-[#141d2e] border border-slate-800/80 hover:border-indigo-500/45 p-5 transition-all duration-200 flex flex-col justify-between min-h-[144px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-slate-500 group-hover:text-indigo-400 transition-colors">
                        TERM 0{sem}
                      </span>
                      <span className="text-slate-600 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all">
                        →
                      </span>
                    </div>

                    <div className="mt-4">
                      <h3 className="text-lg font-semibold text-slate-100 group-hover:text-white transition-colors">
                        Semester {sem}
                      </h3>
                      <div className="mt-2 flex items-center gap-3 text-xs text-slate-400">
                        {loading ? (
                          <span className="inline-block w-24 h-3.5 rounded bg-slate-800 animate-pulse" />
                        ) : (
                          <>
                            <span className="font-medium text-slate-300">
                              {subCount} {subCount === 1 ? 'subject' : 'subjects'}
                            </span>
                            <span className="text-slate-700">·</span>
                            <span>{resCount} materials</span>
                          </>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </ScrollReveal>

      {/* Progressive Reveal Section 2: Resource Categories + Latest Additions */}
      <ScrollReveal>
        <section className="border-t border-slate-800/70 bg-[#0b101c]/70">
          <div className="max-w-7xl mx-auto px-6 lg:px-8 py-14 space-y-10">
            <div className="space-y-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-mono font-medium text-indigo-400 uppercase tracking-wider">
                    Resource Library
                  </p>
                  <h2 className="text-2xl font-bold text-slate-50 tracking-tight mt-1">
                    Browse by Category
                  </h2>
                </div>
                <Link
                  href="/resources"
                  className="text-sm font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
                >
                  Open Resource Explorer →
                </Link>
              </div>

              <div className="grid grid-cols-5 gap-3">
                {RESOURCE_TYPES.map((rt) => (
                  <Link
                    key={rt.key}
                    href={`/resources?type=${rt.key}`}
                    className={`rounded-xl bg-[#0f1623] border border-slate-800/80 ${rt.accentBorderClass} px-4 py-3.5 flex items-center justify-between gap-2 transition-colors hover:bg-[#141d2e]`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${rt.dotClass}`} />
                      <span className="text-sm font-medium text-slate-200 truncate">
                        {rt.label}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">→</span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Latest Added Resources */}
            {(loading || recentResources.length > 0) && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold text-slate-200">
                  Recently Added Materials
                </h3>
                {loading ? (
                  <div className="grid grid-cols-3 gap-4">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-44 rounded-2xl bg-[#0f1623] border border-slate-800/80 animate-pulse"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                    {recentResources.map((res) => (
                      <ResourceCard key={res.id} resource={res} showSubject />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </ScrollReveal>

      {/* Progressive Reveal Section 3: Community Note */}
      <ScrollReveal>
        <section className="max-w-7xl mx-auto px-6 lg:px-8 py-14 w-full">
          <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 px-8 py-10 text-center space-y-3">
            <p className="text-xs font-mono font-medium text-amber-400 uppercase tracking-widest">
              IT Seniors Gateway
            </p>
            <h2 className="text-2xl font-bold text-slate-50 tracking-tight">
              Made with love by IT&apos;29 Seniors for{' '}
              <span className="text-amber-400">ONLY IT&apos;30 Juniors</span>.
            </h2>
            <p className="text-sm text-slate-400 max-w-lg mx-auto">
              Hope we all get along together very well. Register your student profile to connect with the batch and stay updated.
            </p>
            <div className="pt-3 flex items-center justify-center gap-3">
              <Link
                href="/register"
                className="h-9 px-4 inline-flex items-center rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors"
              >
                Create Junior Profile
              </Link>
              <Link
                href="/subjects"
                className="h-9 px-4 inline-flex items-center rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition-colors"
              >
                Explore Curriculum
              </Link>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
