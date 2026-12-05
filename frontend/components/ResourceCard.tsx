import Link from 'next/link';
import { Resource } from '../types';
import { getResourceMeta, isSafeExternalUrl } from '../lib/resourceMeta';

interface ResourceCardProps {
  resource: Resource;
  /** 'compact' renders a high-density smartphone card; 'default' renders the full desktop/responsive card */
  variant?: 'default' | 'compact';
  showSubject?: boolean;
}

export default function ResourceCard({
  resource,
  variant = 'default',
  showSubject = false,
}: ResourceCardProps) {
  const { title, description, type, fileUrl, subject, subjectId } = resource;
  const meta = getResourceMeta(type);
  const safeHref = isSafeExternalUrl(fileUrl) ? fileUrl : '#';

  if (variant === 'compact') {
    return (
      <div
        className={`group flex items-center justify-between gap-3 rounded-xl bg-[#0f1623] border border-slate-800/80 ${meta.accentBorderClass} px-3.5 py-3 transition-colors`}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
              {meta.shortLabel}
            </span>
            {showSubject && subject && (
              <Link
                href={`/subjects/${subjectId}`}
                className="text-[11px] font-mono text-slate-400 hover:text-indigo-300 truncate max-w-[160px]"
              >
                {subject.code || subject.name} · S{subject.semester}
              </Link>
            )}
          </div>
          <h4 className="text-sm font-semibold text-slate-100 leading-snug line-clamp-1">
            {title}
          </h4>
          {description && (
            <p className="text-xs text-slate-400 line-clamp-1">{description}</p>
          )}
        </div>

        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${title}`}
          className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[40px] px-3 rounded-lg bg-slate-900 hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-800 hover:border-indigo-500 text-xs font-semibold transition-colors active:scale-95"
        >
          <span>Open</span>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
          </svg>
        </a>
      </div>
    );
  }

  return (
    <article
      className={`group flex flex-col justify-between rounded-2xl bg-[#0f1623] border border-slate-800/80 ${meta.accentBorderClass} p-5 transition-all duration-200 hover:bg-[#131c2e] hover:shadow-lg hover:shadow-black/25`}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
            {meta.label}
          </span>
          {showSubject && subject && (
            <Link
              href={`/subjects/${subjectId}`}
              className="text-[11px] font-mono text-slate-400 hover:text-indigo-300 transition-colors truncate max-w-[140px]"
              title={subject.name}
            >
              {subject.code ? `${subject.code} · ` : ''}Sem {subject.semester}
            </Link>
          )}
        </div>

        <div className="space-y-1.5">
          <h4 className="text-[15px] font-semibold text-slate-50 leading-snug group-hover:text-indigo-300 transition-colors line-clamp-2">
            {title}
          </h4>
          {description ? (
            <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
              {description}
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              Google Drive academic resource
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 pt-3.5 border-t border-slate-800/70 flex items-center justify-between gap-2">
        {showSubject && subject ? (
          <Link
            href={`/subjects/${subjectId}`}
            className="text-xs text-slate-400 hover:text-slate-200 truncate transition-colors"
          >
            {subject.name}
          </Link>
        ) : (
          <span className="text-[11px] font-mono text-slate-500">Google Drive</span>
        )}

        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-800 hover:border-indigo-500 text-xs font-semibold transition-colors active:scale-95"
        >
          <span>Open Material</span>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
          </svg>
        </a>
      </div>
    </article>
  );
}
