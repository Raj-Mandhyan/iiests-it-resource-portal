import { Resource } from '../types';

interface ResourceCardProps {
  resource: Resource;
}

export default function ResourceCard({ resource }: ResourceCardProps) {
  const { title, description, type, fileUrl } = resource;

  const typeConfigs: Record<
    string,
    {
      label: string;
      bg: string;
      text: string;
      border: string;
      glow: string;
      badge: string;
      watermark: string;
      icon: React.ReactNode;
      bgPattern: React.ReactNode;
    }
  > = {
    NOTES: {
      label: 'LCN_NOTES',
      bg: 'bg-indigo-50/20 dark:bg-indigo-950/10 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/15',
      text: 'text-indigo-700 dark:text-indigo-400',
      border: 'border-indigo-200/50 dark:border-indigo-900/50 hover:border-indigo-400 dark:hover:border-indigo-600',
      glow: 'shadow-indigo-500/5 hover:shadow-indigo-500/10',
      badge: 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200/60 dark:border-indigo-800 text-indigo-700 dark:text-indigo-400',
      watermark: 'NOTES_REF',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      ),
      bgPattern: (
        <div className="absolute inset-0 opacity-[0.06] dark:opacity-[0.03] pointer-events-none z-0">
          <div className="w-full h-full" style={{
            backgroundImage: 'repeating-linear-gradient(0deg, currentColor 0px, currentColor 1px, transparent 1px, transparent 18px)',
          }} />
        </div>
      )
    },
    SYLLABUS: {
      label: 'SYS_PLAN',
      bg: 'bg-emerald-50/20 dark:bg-emerald-950/10 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/15',
      text: 'text-emerald-700 dark:text-emerald-450 dark:text-emerald-400',
      border: 'border-emerald-200/50 dark:border-emerald-900/50 hover:border-emerald-400 dark:hover:border-emerald-600',
      glow: 'shadow-emerald-500/5 hover:shadow-emerald-500/10',
      badge: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/60 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400',
      watermark: 'SYLLABUS_INDEX',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
      ),
      bgPattern: (
        <div className="absolute inset-0 opacity-[0.05] dark:opacity-[0.03] pointer-events-none z-0 flex flex-col justify-around py-2 px-4">
          <div className="w-full h-1 bg-current" />
          <div className="w-3/4 h-1 bg-current" />
          <div className="w-5/6 h-1 bg-current" />
        </div>
      )
    },
    LAB: {
      label: 'LAB_MANUAL',
      bg: 'bg-purple-50/20 dark:bg-purple-950/10 hover:bg-purple-50/40 dark:hover:bg-purple-950/15',
      text: 'text-purple-700 dark:text-purple-400',
      border: 'border-purple-200/50 dark:border-purple-900/50 hover:border-purple-400 dark:hover:border-purple-600',
      glow: 'shadow-purple-500/5 hover:shadow-purple-500/10',
      badge: 'bg-purple-50 dark:bg-purple-950/60 border-purple-200/60 dark:border-purple-800 text-purple-700 dark:text-purple-400',
      watermark: 'LAB_ENG_GUIDE',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
        </svg>
      ),
      bgPattern: (
        <div className="absolute inset-0 opacity-[0.06] dark:opacity-[0.03] pointer-events-none z-0">
          {/* Engineering grid squares */}
          <div className="w-full h-full" style={{
            backgroundImage: 'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
            backgroundSize: '14px 14px'
          }} />
        </div>
      )
    },
    QUESTION_PAPER: {
      label: 'EXM_RECORD',
      bg: 'bg-amber-50/20 dark:bg-amber-950/10 hover:bg-amber-50/40 dark:hover:bg-amber-950/15',
      text: 'text-amber-700 dark:text-amber-450 dark:text-amber-400',
      border: 'border-amber-200/50 dark:border-amber-900/50 hover:border-amber-400 dark:hover:border-amber-600',
      glow: 'shadow-amber-500/5 hover:shadow-amber-500/10',
      badge: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200/60 dark:border-amber-800 text-amber-700 dark:text-amber-400',
      watermark: 'EXAM_ARCHIVE_Q',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
      bgPattern: (
        <div className="absolute inset-0 opacity-[0.05] dark:opacity-[0.02] pointer-events-none z-0 flex items-center justify-center font-mono font-black text-6xl tracking-wider select-none">
          QP
        </div>
      )
    },
    REFERENCE: {
      label: 'REF_TEXTBOOK',
      bg: 'bg-rose-50/20 dark:bg-rose-950/10 hover:bg-rose-50/40 dark:hover:bg-rose-950/15',
      text: 'text-rose-700 dark:text-rose-450 dark:text-rose-455',
      border: 'border-rose-200/50 dark:border-rose-900/50 hover:border-rose-400 dark:hover:border-rose-600',
      glow: 'shadow-rose-500/5 hover:shadow-rose-500/10',
      badge: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200/60 dark:border-rose-800 text-rose-700 dark:text-rose-400',
      watermark: 'BOOK_REF_VOL',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18" />
        </svg>
      ),
      bgPattern: (
        <div className="absolute inset-0 opacity-[0.06] dark:opacity-[0.03] pointer-events-none z-0 flex gap-1 items-stretch py-2 pl-3">
          <div className="w-1.5 bg-current rounded-full" />
          <div className="w-[3px] bg-current rounded-full" />
        </div>
      )
    },
  };

  const config = typeConfigs[type] || typeConfigs.NOTES;

  return (
    <div className={`relative group ${config.bg} border ${config.border} rounded-2xl p-5 shadow-sm ${config.glow} transition-all duration-300 flex flex-col justify-between overflow-hidden tech-clip-sm`}>
      {/* Decorative dynamic background pattern */}
      <span className={config.text}>{config.bgPattern}</span>

      {/* Watermark decorative label */}
      <div className="absolute top-2 right-2 text-[7px] font-mono text-slate-350 dark:text-slate-700/60 select-none tracking-widest font-semibold uppercase">
        {config.watermark}_01 // ACTIVE
      </div>

      <div className="space-y-4 relative z-10">
        {/* Type Badge & Icon */}
        <div className="flex items-center justify-between">
          <span className={`px-2.5 py-0.5 rounded-md text-[9px] font-mono font-bold tracking-wider uppercase border ${config.badge}`}>
            {config.label}
          </span>
          <span className={`${config.text} p-1 bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 rounded-lg shadow-sm`}>
            {config.icon}
          </span>
        </div>

        {/* Title & Description */}
        <div className="space-y-2">
          <h4 className="font-extrabold text-slate-900 dark:text-white leading-snug text-[15px] group-hover:text-indigo-650 dark:group-hover:text-indigo-400 transition-colors">
            {title}
          </h4>
          {description ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
              {description}
            </p>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-600 italic">
              No description details specified for this document.
            </p>
          )}
        </div>
      </div>

      {/* Button link to PDF */}
      <div className="mt-6 relative z-10">
        <a
          href={fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-indigo-650 hover:text-white dark:bg-slate-900 dark:hover:bg-indigo-600 text-slate-750 dark:text-slate-250 hover:border-transparent dark:hover:border-transparent text-[10px] font-bold uppercase tracking-wider rounded-lg border border-slate-200/80 dark:border-slate-800 shadow-sm transition-all duration-200 active:scale-95 cursor-pointer"
        >
          Open Material
          <svg className="w-3.5 h-3.5 opacity-80 group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
        </a>
      </div>
    </div>
  );
}
