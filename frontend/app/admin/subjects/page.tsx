'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '../../../lib/api';
import { Subject, PaginationMeta } from '../../../types';

const ADMIN_SUBJECTS_PAGE_SIZE = 20;
const inputClass =
  'w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500';

export default function ManageSubjects() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [semester, setSemester] = useState<number>(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [subjectToDelete, setSubjectToDelete] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSubjects = useCallback(async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSubjects(undefined, undefined, {
        page: targetPage,
        limit: ADMIN_SUBJECTS_PAGE_SIZE,
      });
      if (res.success && res.data) {
        setSubjects(res.data);
        setPagination(res.pagination || null);
      } else {
        setError(res.message || 'Failed to retrieve subjects list.');
      }
    } catch {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchSubjects(page);
    });
    return () => cancelAnimationFrame(id);
  }, [page, fetchSubjects]);

  const openCreateModal = () => {
    setModalMode('create');
    setEditingSubject(null);
    setName('');
    setCode('');
    setSemester(1);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (subject: Subject) => {
    setModalMode('edit');
    setEditingSubject(subject);
    setName(subject.name);
    setCode(subject.code || '');
    setSemester(subject.semester);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openDeleteModal = (subject: Subject) => {
    setSubjectToDelete(subject);
    setIsDeleteModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim() || !code.trim()) {
      setFormError('Subject Name and Course Code are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const res = await api.createSubject({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          semester,
        });
        if (res.success) {
          setIsModalOpen(false);
          void fetchSubjects(page);
        } else {
          setFormError(res.message || 'Failed to create subject.');
        }
      } else if (modalMode === 'edit' && editingSubject) {
        const res = await api.updateSubject(editingSubject.id, {
          name: name.trim(),
          code: code.trim().toUpperCase(),
          semester,
        });
        if (res.success) {
          setIsModalOpen(false);
          void fetchSubjects(page);
        } else {
          setFormError(res.message || 'Failed to update subject.');
        }
      }
    } catch {
      setFormError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!subjectToDelete) return;
    setDeleting(true);
    try {
      const res = await api.deleteSubject(subjectToDelete.id);
      if (res.success) {
        setIsDeleteModalOpen(false);
        setSubjectToDelete(null);
        void fetchSubjects(page);
      } else {
        alert(res.message || 'Failed to delete subject.');
      }
    } catch {
      alert('Unable to reach server.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div>
          <p className="text-xs font-mono text-indigo-400 uppercase tracking-wider">Subjects CMS</p>
          <h1 className="text-xl md:text-2xl font-bold text-slate-50 tracking-tight mt-0.5">
            Manage Subjects
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>+ Add Subject</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 flex items-center justify-between gap-3">
          <p className="text-xs text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => fetchSubjects(page)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading && subjects.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-16 rounded-xl bg-[#0f1623] border border-slate-800/80 animate-pulse" />
          ))}
        </div>
      ) : subjects.length === 0 ? (
        <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-100">No subjects registered yet</p>
          <p className="text-xs text-slate-400">Click &ldquo;+ Add Subject&rdquo; to create the first record.</p>
        </div>
      ) : (
        <>
          {/* MOBILE MANAGEMENT CARDS (No horizontal table overflow) */}
          <div className="md:hidden space-y-2.5">
            {subjects.map((subject) => (
              <div
                key={subject.id}
                className="rounded-xl bg-[#0f1623] border border-slate-800/80 p-3.5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[11px] text-indigo-300">
                        {subject.code || '—'}
                      </span>
                      <span className="text-xs font-mono text-slate-400">Sem 0{subject.semester}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-100 mt-1.5">{subject.name}</h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/12 text-indigo-300 font-mono text-xs shrink-0">
                    {subject._count?.resources ?? 0} files
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/70">
                  <button
                    type="button"
                    onClick={() => openEditModal(subject)}
                    className="min-h-[38px] rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeleteModal(subject)}
                    className="min-h-[38px] rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-400 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* DESKTOP DATA TABLE */}
          <div className="hidden md:block rounded-2xl bg-[#0f1623] border border-slate-800/80 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 border-b border-slate-800/80 text-slate-400 font-medium">
                <tr>
                  <th className="px-5 py-3.5">Subject</th>
                  <th className="px-5 py-3.5">Code</th>
                  <th className="px-5 py-3.5">Semester</th>
                  <th className="px-5 py-3.5">Materials</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {subjects.map((subject) => (
                  <tr key={subject.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-slate-100">{subject.name}</td>
                    <td className="px-5 py-3.5 font-mono text-indigo-300">{subject.code || '—'}</td>
                    <td className="px-5 py-3.5 text-slate-300">Semester 0{subject.semester}</td>
                    <td className="px-5 py-3.5 font-mono text-slate-300">{subject._count?.resources ?? 0}</td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(subject)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteModal(subject)}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 font-medium cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
              <span className="font-mono text-slate-400">
                Page {pagination.page ?? page} / {pagination.totalPages} ({pagination.total})
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={(pagination.page ?? page) <= 1}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0f1623] border border-slate-800 text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!pagination.hasMore}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0f1623] border border-slate-800 text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0f1623] border border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-100">
                {modalMode === 'create' ? 'Add Subject' : 'Edit Subject'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-200 px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                  {formError}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Subject Name</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Data Structures" className={inputClass} />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Course Code</label>
                <input type="text" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. CS8391" className={inputClass} />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Semester</label>
                <select value={semester} onChange={(e) => setSemester(parseInt(e.target.value, 10))} className={inputClass}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                    <option key={sem} value={sem}>Semester {sem}</option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="min-h-[40px] px-4 rounded-xl border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
                  {submitting ? 'Saving...' : 'Save Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {isDeleteModalOpen && subjectToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setIsDeleteModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0f1623] border border-rose-500/30 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-rose-400">Delete Subject?</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Deleting <strong>{subjectToDelete.name}</strong> will permanently remove its{' '}
              <strong>{subjectToDelete._count?.resources ?? 0}</strong> linked resource references.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsDeleteModalOpen(false)} className="min-h-[40px] px-4 rounded-xl border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer">
                Cancel
              </button>
              <button type="button" disabled={deleting} onClick={handleDeleteConfirm} className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
                {deleting ? 'Deleting...' : 'Delete Subject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
