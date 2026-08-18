import Link from 'next/link';
import { api } from '../../../lib/api';
import ResourceCard from '../../../components/ResourceCard';

interface SubjectDetailsPageProps {
  params: Promise<{ id: string }>;
}

export default async function SubjectDetailsPage({ params }: SubjectDetailsPageProps) {
  const { id } = await params;
  const res = await api.getSubject(id);

  if (!res.success || !res.data) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-6 flex-1 flex flex-col justify-center items-center w-full">
        <div className="p-8 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 rounded-xl w-full">
          <p className="text-rose-700 dark:text-rose-455 font-bold text-lg">
            Subject Not Found
          </p>
          <p className="text-xs text-rose-500 dark:text-rose-400 mt-1">
            {res.message || 'We could not load this subject detail page. The requested resource ID may be invalid.'}
          </p>
        </div>
        <Link
          href="/subjects"
          className="inline-block px-5 py-2.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg text-sm font-semibold hover:opacity-90 shadow transition-all active:scale-95"
        >
          ← Back to Subjects
        </Link>
      </div>
    );
  }

  const subject = res.data;
  const resources = subject.resources || [];

  // Group resources by type
  const notesResources = resources.filter((r) => r.type === 'NOTES');
  const labResources = resources.filter((r) => r.type === 'LAB');
  const syllabusResources = resources.filter((r) => r.type === 'SYLLABUS');
  const questionPaperResources = resources.filter((r) => r.type === 'QUESTION_PAPER');
  const referenceResources = resources.filter((r) => r.type === 'REFERENCE');

  const sections = [
    { title: 'Subject Syllabus', list: syllabusResources, emptyMsg: 'No syllabus uploaded yet.' },
    { title: 'Subject Notes', list: notesResources, emptyMsg: 'No notes uploaded yet.' },
    { title: 'Lab Materials & Manuals', list: labResources, emptyMsg: 'No lab resources uploaded yet.' },
    { title: 'Exam Question Papers', list: questionPaperResources, emptyMsg: 'No previous papers uploaded yet.' },
    { title: 'Reference Materials', list: referenceResources, emptyMsg: 'No reference materials uploaded yet.' },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 flex-1 w-full flex flex-col animate-fade-in">
      {/* Back navigation */}
      <div>
        <Link
          href="/subjects"
          className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-indigo-650 dark:text-indigo-400 hover:text-indigo-500 uppercase tracking-wider transition-colors"
        >
          ← Back to Subjects Directory
        </Link>
      </div>

      {/* Subject Header Console */}
      <div className="bg-white/40 dark:bg-slate-900/30 border border-slate-200/60 dark:border-slate-900 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4 backdrop-blur-sm bg-tech-dots relative overflow-hidden tech-clip">
        {/* Decorative corner cross */}
        <div className="absolute right-4 top-4 hidden sm:block font-mono text-[9px] text-slate-400 dark:text-slate-655 tracking-wider select-none">
          SECURE_INDEX // SEM_0{subject.semester}
        </div>
        
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="px-2.5 py-0.5 bg-indigo-550/10 dark:bg-indigo-400/10 border border-indigo-500/20 dark:border-indigo-400/20 text-[9px] font-mono font-bold rounded text-indigo-650 dark:text-indigo-400 uppercase tracking-widest">
              {subject.code || 'CODE PENDING'}
            </span>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-none mt-2 uppercase">
              {subject.name}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-3.5 py-1.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold uppercase tracking-wider rounded-lg border border-indigo-100/50 dark:border-indigo-900/20">
              Semester 0{subject.semester}
            </span>
            <span className="px-3.5 py-1.5 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-350 text-[10px] font-bold uppercase tracking-wider rounded-lg border border-slate-200/60 dark:border-slate-800">
              {resources.length} {resources.length === 1 ? 'Reference' : 'References'}
            </span>
          </div>
        </div>
      </div>

      {/* Resources Groups */}
      <div className="space-y-12 flex-1">
        {sections.map((section, idx) => {
          const hasItems = section.list.length > 0;
          return (
            <div key={idx} className="space-y-6">
              <div className="border-b border-slate-200/60 dark:border-slate-900 pb-3">
                <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5 uppercase">
                  <span className="w-1.5 h-4 bg-indigo-500 rounded" />
                  {section.title}
                  <span className="text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-md border border-slate-200/50 dark:border-slate-800">
                    {section.list.length}
                  </span>
                </h3>
              </div>

              {!hasItems ? (
                <div className="p-8 bg-slate-50/20 dark:bg-slate-900/10 border border-dashed border-slate-200/80 dark:border-slate-900 rounded-2xl text-center backdrop-blur-sm tech-clip">
                  <p className="text-xs text-slate-450 dark:text-slate-500 font-medium tracking-wide">
                    {section.emptyMsg}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                  {section.list.map((resource) => (
                    <ResourceCard key={resource.id} resource={resource} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
