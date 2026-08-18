'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../lib/api';
import { Subject } from '../../../types';

export default function ManageSubjects() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);

  // Fields
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [semester, setSemester] = useState<number>(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete states
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [subjectToDelete, setSubjectToDelete] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSubjects = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSubjects();
      if (res.success && res.data) {
        setSubjects(res.data);
      } else {
        setError(res.message || 'Failed to retrieve subjects list.');
      }
    } catch {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubjects();
  }, []);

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
        const res = await api.createSubject({ name: name.trim(), code: code.trim().toUpperCase(), semester });
        if (res.success) {
          setIsModalOpen(false);
          fetchSubjects();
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
          fetchSubjects();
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
        fetchSubjects();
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
    <div className="space-y-6 w-full max-w-6xl mx-auto animate-fade-in text-left">
      {/* Title block */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-850 pb-6">
        <div>
          <span className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest">// CURRICULUM_INDEX</span>
          <h2 className="text-3xl font-black text-white tracking-tight uppercase mt-1">Subject Configuration</h2>
          <p className="text-xs text-slate-400 mt-1">Configure subjects, codes, and map them to targeted semesters.</p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-650 hover:bg-indigo-600 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer text-xs uppercase tracking-wider border border-indigo-500/30"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Add Subject
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-rose-950/20 border border-rose-900/35 rounded-xl text-center max-w-xl mx-auto space-y-3 animate-shake">
          <p className="text-rose-400 font-bold text-xs uppercase tracking-wide">⚠️ CONNECTION_ERROR: {error}</p>
          <button
            onClick={fetchSubjects}
            className="px-3.5 py-1.5 bg-rose-650 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
          >
            Retry Handshake
          </button>
        </div>
      )}

      {/* Loading state / Subject list table */}
      {loading && subjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Syncing academic subjects list...</p>
        </div>
      ) : subjects.length === 0 ? (
        <div className="p-16 text-center bg-slate-900 border border-slate-850 rounded-2xl max-w-md mx-auto tech-clip shadow-sm">
          <p className="text-white font-black text-sm uppercase tracking-wider">No subjects registered yet</p>
          <p className="text-xs text-slate-500 mt-2">
            Click "+ Add Subject" to commit the first record to the database schema.
          </p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-850 rounded-2xl shadow-sm overflow-hidden overflow-x-auto w-full tech-clip">
          <table className="min-w-full divide-y divide-slate-850 text-left text-xs font-medium">
            <thead className="bg-slate-950/50 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-6 py-4">Subject Title</th>
                <th className="px-6 py-4">Course Code</th>
                <th className="px-6 py-4">Target Semester</th>
                <th className="px-6 py-4">Mapped Materials</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-850 text-slate-350">
              {subjects.map((subject) => (
                <tr key={subject.id} className="hover:bg-slate-850/30 transition-colors">
                  <td className="px-6 py-4 font-bold text-white text-xs uppercase">{subject.name}</td>
                  <td className="px-6 py-4 font-mono text-[11px] text-slate-400 uppercase">{subject.code || '-'}</td>
                  <td className="px-6 py-4">SEMESTER 0{subject.semester}</td>
                  <td className="px-6 py-4">
                    <span className="px-2.5 py-0.5 bg-indigo-955 bg-indigo-950/50 text-indigo-400 text-[10px] font-mono font-bold rounded border border-indigo-900/30">
                      {subject._count?.resources ?? 0}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      onClick={() => openEditModal(subject)}
                      className="px-3 py-1.5 bg-slate-950 hover:bg-slate-850 text-slate-300 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-colors border border-slate-800"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => openDeleteModal(subject)}
                      className="px-3 py-1.5 bg-rose-955 bg-rose-950/20 hover:bg-rose-900/35 text-rose-450 border border-rose-900/30 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-colors"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Form Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden tech-clip">
            <div className="px-6 py-5 border-b border-slate-800 flex justify-between items-center">
              <h3 className="font-black text-lg text-white uppercase tracking-tight">
                {modalMode === 'create' ? 'Add Subject Record' : 'Edit Subject Record'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleFormSubmit}>
              <div className="p-6 space-y-4">
                {formError && (
                  <div className="p-3.5 bg-rose-950/20 border border-rose-900/35 rounded-xl text-xs font-bold text-rose-400 text-center animate-shake uppercase tracking-wide">
                    ⚠️ ERROR: {formError}
                  </div>
                )}
                
                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Subject Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Programming Fundamentals"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Course Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CS101"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Academic Semester</label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(parseInt(e.target.value, 10))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                      <option key={sem} value={sem} className="bg-slate-900 text-white font-semibold">
                        SEMESTER 0{sem}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Form Actions Footer */}
              <div className="px-6 py-4 bg-slate-950/50 border-t border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-800 text-slate-350 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-lg text-xs font-bold uppercase tracking-wider shadow border border-indigo-550/20 active:scale-95 transition-all disabled:opacity-50"
                >
                  {submitting ? 'Syncing...' : 'Save subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Warning Modal */}
      {isDeleteModalOpen && subjectToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-955/50 dark:bg-slate-955/80 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden tech-clip">
            {/* Modal Title */}
            <div className="px-6 py-5 border-b border-slate-800">
              <h3 className="font-black text-lg text-rose-500 flex items-center gap-2 leading-none uppercase tracking-tight">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                Danger // Delete Subject
              </h3>
            </div>

            {/* Modal warning text */}
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed font-medium">
                Are you sure you want to purge the subject <strong className="text-white font-bold">{subjectToDelete.name} ({subjectToDelete.code})</strong> from the database index?
              </p>
              
              <div className="p-4 bg-rose-955 bg-rose-950/20 border border-rose-900/30 rounded-xl">
                <p className="text-[10px] text-rose-400 font-semibold leading-relaxed uppercase tracking-wider">
                  ⚠️ WARNING: Purging this subject record will also delete its <strong>{subjectToDelete._count?.resources ?? 0} mapped resource document references</strong>. This database action is permanent.
                </p>
              </div>
            </div>

            {/* Modal actions footer */}
            <div className="px-6 py-4 bg-slate-950/50 border-t border-slate-800 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 border border-slate-800 text-slate-350 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold uppercase tracking-wider active:scale-95 transition-all disabled:opacity-50 border border-rose-500/20"
              >
                {deleting ? 'Purging...' : 'Confirm Purge'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
