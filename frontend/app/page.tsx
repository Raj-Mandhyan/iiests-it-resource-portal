'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../lib/api';
import ScrollReveal from '../components/ScrollReveal';

export default function Home() {
  const router = useRouter();
  const [dbStatus, setDbStatus] = useState<'loading' | 'connected' | 'disconnected' | 'error'>('loading');
  const [healthMessage, setHealthMessage] = useState<string>('Checking connection...');
  const [loadingSubjects, setLoadingSubjects] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Dynamic counts per semester
  const [semesterSubjectsCount, setSemesterSubjectsCount] = useState<number[]>(Array(8).fill(0));
  const [semesterResourcesCount, setSemesterResourcesCount] = useState<number[]>(Array(8).fill(0));

  useEffect(() => {
    async function loadData() {
      // 1. Verify health status
      const health = await api.getHealth();
      if (health.success && health.database === 'connected') {
        setDbStatus('connected');
        setHealthMessage('Database connected');
      } else {
        setDbStatus((health.database as any) || 'disconnected');
        setHealthMessage(health.message || 'Unable to connect to database.');
      }

      // 2. Fetch subjects list to calculate counts
      const res = await api.getSubjects();
      if (res.success && res.data) {
        const subCounts = Array(8).fill(0);
        const resCounts = Array(8).fill(0);
        
        res.data.forEach((sub) => {
          if (sub.semester >= 1 && sub.semester <= 8) {
            subCounts[sub.semester - 1]++;
            resCounts[sub.semester - 1] += sub._count?.resources || 0;
          }
        });
        
        setSemesterSubjectsCount(subCounts);
        setSemesterResourcesCount(resCounts);
      }
      setLoadingSubjects(false);
    }
    loadData();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim() !== '') {
      router.push(`/subjects?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <div className="flex-1 bg-slate-50 text-slate-855 dark:bg-slate-950 dark:text-slate-100 flex flex-col transition-colors duration-300 animate-fade-in">
      {/* Premium Hero Section */}
      <section className="relative overflow-hidden py-24 sm:py-32 border-b border-slate-200/60 dark:border-slate-900 bg-white/30 dark:bg-slate-955/20 dark:bg-slate-950/20 backdrop-blur-[2px] bg-tech-dots">
        {/* Soft technical glow circles */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-full opacity-25 dark:opacity-30 pointer-events-none z-0">
          <div className="absolute top-[-30%] left-[15%] w-[450px] h-[450px] rounded-full bg-indigo-500/30 dark:bg-indigo-600/20 blur-[130px] animate-pulse-glow" style={{ animationDuration: '4s' }} />
          <div className="absolute bottom-[-20%] right-[15%] w-[400px] h-[400px] rounded-full bg-violet-500/20 dark:bg-violet-600/10 blur-[120px] animate-pulse-glow" style={{ animationDuration: '6s' }} />
        </div>

        {/* Cyber/Tech aesthetic grid framing */}
        <div className="absolute inset-0 border-y border-indigo-500/5 dark:border-indigo-400/5 pointer-events-none" />
        <div className="absolute left-6 top-6 hidden lg:flex items-center gap-1.5 text-[10px] font-mono text-slate-400 dark:text-slate-655 tracking-wider select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
          <span>SYS_READY // DEPT_PORTAL_ACTIVE</span>
        </div>
        <div className="absolute right-6 top-6 hidden lg:flex items-center gap-1.5 text-[10px] font-mono text-slate-400 dark:text-slate-655 tracking-wider select-none">
          <span>LATENCY: 14MS // CLOUD_SECURE</span>
        </div>

        <div className="max-w-4xl mx-auto space-y-8 relative z-10 px-4 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold rounded-full uppercase tracking-widest border border-indigo-100/50 dark:border-indigo-900/30 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 animate-ping" />
            Information Technology Department
          </div>
          
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-slate-900 dark:text-white leading-[1.1] max-w-3xl mx-auto uppercase">
            Acquire resources.<br />
            Select semester.<br />
            <span className="bg-gradient-to-r from-indigo-650 via-violet-600 to-cyan-500 dark:from-indigo-400 dark:via-violet-400 dark:to-cyan-400 bg-clip-text text-transparent drop-shadow-sm font-mono tracking-tighter">
              Accelerate learning.
            </span>
          </h1>

          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-xl mx-auto leading-relaxed font-medium">
            A secure digital terminal for junior B.Tech IT students. Download curated notes, structured syllabus maps, lab manuals, and previous year exams.
          </p>

          {/* Quick Search */}
          <form onSubmit={handleSearchSubmit} className="max-w-lg mx-auto pt-4 flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search resources by title or code (e.g. CS8391)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-4 pr-10 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-550/30 focus:border-indigo-600 dark:text-white transition-all shadow-sm backdrop-blur-md font-medium"
              />
              <span className="absolute right-3.5 top-3.5 text-slate-400 pointer-events-none">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
            </div>
            <button
              type="submit"
              className="px-6 py-3 bg-indigo-650 hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-550 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer border border-indigo-700/20"
            >
              Query
            </button>
          </form>

          <div className="flex justify-center gap-4 pt-2">
            <Link
              href="/subjects"
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-850 text-slate-655 dark:text-slate-350 rounded-xl text-xs font-bold transition-all border border-slate-200/50 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 active:scale-98"
            >
              Browse Subject Index
            </Link>
          </div>
        </div>
      </section>

      {/* Main Grid Semester Section wrapped in ScrollReveal */}
      <ScrollReveal className="w-full">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-20 flex-1 w-full space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-l-4 border-indigo-600 dark:border-indigo-500 pl-4">
            <div className="space-y-1">
              <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
                CURRICULUM MODULES
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight uppercase">
                Academic Semesters
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
                Select your current academic term below to retrieve official reference materials.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
              const subCount = semesterSubjectsCount[sem - 1];
              const resCount = semesterResourcesCount[sem - 1];
              
              return (
                <Link
                  key={sem}
                  href={`/subjects?semester=${sem}`}
                  className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-900 rounded-2xl p-6 shadow-sm hover:shadow-md hover:border-indigo-550 dark:hover:border-indigo-500/50 transition-all duration-300 group flex flex-col justify-between relative overflow-hidden tech-clip"
                >
                  {/* Tech corner accent */}
                  <div className="absolute top-0 right-0 w-8 h-8 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="absolute top-0 right-0 w-2 h-2 bg-indigo-500" />
                    <div className="absolute top-0 right-0 w-1 h-8 bg-indigo-500/20" />
                    <div className="absolute top-0 right-0 w-8 h-1 bg-indigo-500/20" />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-mono font-bold text-slate-450 dark:text-slate-550 uppercase tracking-wider">
                        Module // Term {sem}
                      </span>
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-800 group-hover:bg-indigo-550 dark:group-hover:bg-indigo-500 transition-colors" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-4 tracking-tight leading-snug group-hover:text-indigo-655 dark:group-hover:text-indigo-400 transition-colors">
                      Semester 0{sem}
                    </h3>
                  </div>
                  <div className="mt-12 pt-4 border-t border-slate-100 dark:border-slate-900 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {loadingSubjects ? (
                          <span className="inline-block w-16 h-3 bg-slate-100 dark:bg-slate-850 animate-pulse rounded" />
                        ) : (
                          `${subCount} ${subCount === 1 ? 'Subject' : 'Subjects'}`
                        )}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">
                        {loadingSubjects ? '' : `${resCount} resources`}
                      </span>
                    </div>
                    <span className="flex items-center gap-1 font-bold text-indigo-650 dark:text-indigo-400 group-hover:translate-x-1 transition-transform uppercase tracking-wider text-[10px]">
                      Fetch
                      <span className="font-sans">→</span>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* Premium Human-Tech Closing Section wrapped in ScrollReveal */}
      <ScrollReveal className="w-full">
        <section className="relative overflow-hidden py-16 px-4 bg-slate-900 dark:bg-slate-970/40 border-t border-slate-200/50 dark:border-slate-900 w-full flex flex-col items-center justify-center bg-tech-dots">
          {/* Glowing fiery amber ambient blur */}
          <div className="absolute inset-0 pointer-events-none opacity-20 dark:opacity-25 z-0">
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-96 h-48 bg-gradient-to-t from-orange-500/25 to-rose-600/0 blur-[60px]" />
          </div>

          <div className="max-w-3xl mx-auto space-y-5 text-center relative z-10">
            {/* Subtle logo/icon motif */}
            <div className="inline-flex items-center gap-2">
              <span className="h-[1px] w-8 bg-gradient-to-r from-transparent to-orange-500/50" />
              <div className="flex items-center gap-1 font-mono text-[9px] font-bold text-orange-500 uppercase tracking-widest">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
                IT_SENIORS_GATEWAY
              </div>
              <span className="h-[1px] w-8 bg-gradient-to-l from-transparent to-orange-500/50" />
            </div>

            {/* Emotional closing message EXACT wording */}
            <div className="space-y-3">
              <p className="text-lg sm:text-2xl font-black text-slate-800 dark:text-slate-100 uppercase tracking-tight max-w-xl mx-auto leading-tight">
                Made with love by IT&apos;29 Seniors<br />
                for <span className="bg-gradient-to-r from-orange-650 via-amber-500 to-yellow-450 dark:from-orange-500 dark:via-amber-400 dark:to-yellow-350 bg-clip-text text-transparent">ONLY IT&apos;30 Juniors</span>.
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest font-mono">
                Hope we all get along together very well.
              </p>
            </div>

            {/* Thin technical divider */}
            <div className="w-24 h-[1px] bg-gradient-to-r from-transparent via-slate-200 dark:via-slate-800 to-transparent mx-auto mt-4" />
          </div>
        </section>
      </ScrollReveal>

      {/* Database connection status bar */}
      <section className="bg-slate-100/50 dark:bg-slate-950/70 border-t border-slate-200/60 dark:border-slate-900 py-3.5 relative z-10 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 flex justify-between items-center text-[10px] font-mono text-slate-500 dark:text-slate-500 gap-4">
          <div className="flex items-center gap-2">
            <span className={`relative flex h-2 w-2`}>
              {dbStatus === 'connected' ? (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </>
              ) : dbStatus === 'loading' ? (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                </>
              ) : (
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
              )}
            </span>
            <span>GATEWAY_STATUS: {healthMessage.toUpperCase()}</span>
          </div>
          <div className="hidden sm:block">
            <span>SECURE_CONNECTION: TLS_1.3</span>
          </div>
        </div>
      </section>
    </div>
  );
}

