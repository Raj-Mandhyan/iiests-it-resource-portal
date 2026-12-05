import Link from 'next/link';
import { api } from '../../../lib/api';
import SubjectResourcesClient from '../../../components/SubjectResourcesClient';

interface SubjectDetailsPageProps {
  params: Promise<{ id: string }>;
}

export default async function SubjectDetailsPage({ params }: SubjectDetailsPageProps) {
  const { id } = await params;
  const res = await api.getSubject(id, { page: 1, limit: 20 });

  if (!res.success || !res.data) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-5 flex-1 flex flex-col justify-center items-center w-full">
        <div className="p-6 rounded-2xl bg-rose-500/8 border border-rose-500/25 w-full space-y-2">
          <p className="text-rose-300 font-semibold text-base">Subject Not Found</p>
          <p className="text-xs text-slate-400">
            {res.message || 'We could not load this subject detail page. The requested ID may be invalid.'}
          </p>
        </div>
        <Link
          href="/subjects"
          className="min-h-[44px] px-5 inline-flex items-center rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
        >
          ← Back to Subjects
        </Link>
      </div>
    );
  }

  const subject = res.data;
  const resources = subject.resources || [];
  const totalResources = res.pagination?.total ?? resources.length;

  return (
    <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 md:py-10 space-y-5 md:space-y-8 flex-1 w-full flex flex-col">
      {/* Breadcrumb Back Navigation */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/subjects?semester=${subject.semester}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
        >
          ← Semester {subject.semester} Subjects
        </Link>
        <Link
          href="/resources"
          className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
        >
          All Resources
        </Link>
      </div>

      {/* Responsive Subject Header */}
      <section className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-4 md:p-7">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/12 border border-indigo-500/25 font-mono text-xs font-semibold text-indigo-300">
                {subject.code || 'CODE PENDING'}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-slate-900 border border-slate-800 font-mono text-xs text-slate-300">
                Semester 0{subject.semester}
              </span>
            </div>
            <h1 className="text-xl md:text-3xl font-bold text-slate-50 tracking-tight leading-snug">
              {subject.name}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800/80 text-center">
              <p className="font-mono text-lg font-bold text-slate-50 leading-none">
                {totalResources}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {totalResources === 1 ? 'Material' : 'Materials'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Category Tabs + Paginated Resource List/Grid */}
      <SubjectResourcesClient
        subjectId={subject.id}
        initialResources={resources}
        initialPagination={res.pagination}
      />
    </div>
  );
}
