'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../lib/api';
import { Resource, Subject } from '../../../types';

type ResourceType = 'SYLLABUS' | 'NOTES' | 'LAB' | 'QUESTION_PAPER' | 'REFERENCE';

export default function ManageResources() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingResource, setEditingResource] = useState<Resource | null>(null);

  // Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<ResourceType>('NOTES');
  const [subjectId, setSubjectId] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete states
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [resourceToDelete, setResourceToDelete] = useState<Resource | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [resData, subData] = await Promise.all([
        api.getResources(),
        api.getSubjects(),
      ]);

      if (resData.success && resData.data) {
        setResources(resData.data);
      } else {
        setError(resData.message || 'Failed to retrieve resources directory.');
      }

      if (subData.success && subData.data) {
        setSubjects(subData.data);
        if (subData.data.length > 0) {
          setSubjectId(subData.data[0].id);
        }
      }
    } catch {
      setError('A connection handshake error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    if (subjects.length === 0) {
      alert('You must add at least one subject record first.');
      return;
    }
    setModalMode('create');
    setEditingResource(null);
    setTitle('');
    setDescription('');
    setType('NOTES');
    setSubjectId(subjects[0].id);
    setFileUrl('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (resource: Resource) => {
    setModalMode('edit');
    setEditingResource(resource);
    setTitle(resource.title);
    setDescription(resource.description || '');
    setType(resource.type as ResourceType);
    setSubjectId(resource.subjectId);
    setFileUrl(resource.fileUrl);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openDeleteModal = (resource: Resource) => {
    setResourceToDelete(resource);
    setIsDeleteModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim() || !fileUrl.trim() || !subjectId) {
      setFormError('Title, URL, and Subject are required fields.');
      return;
    }

    if (!fileUrl.trim().startsWith('http://') && !fileUrl.trim().startsWith('https://')) {
      setFormError('Invalid document URL format. Make sure it starts with https://');
      return;
    }

    setSubmitting(true);

    const payload = {
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      subjectId,
      fileUrl: fileUrl.trim(),
    };

    try {
      if (modalMode === 'create') {
        const res = await api.createResource(payload);
        if (res.success) {
          setIsModalOpen(false);
          loadData();
        } else {
          setFormError(res.message || 'Failed to create resource link.');
        }
      } else if (modalMode === 'edit' && editingResource) {
        const res = await api.updateResource(editingResource.id, payload);
        if (res.success) {
          setIsModalOpen(false);
          loadData();
        } else {
          setFormError(res.message || 'Failed to update resource link.');
        }
      }
    } catch {
      setFormError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!resourceToDelete) return;
    setDeleting(true);

    try {
      const res = await api.deleteResource(resourceToDelete.id);
      if (res.success) {
        setIsDeleteModalOpen(false);
        setResourceToDelete(null);
        loadData();
      } else {
        alert(res.message || 'Failed to delete resource link.');
      }
    } catch {
      alert('Unable to contact the server.');
    } finally {
      setDeleting(false);
    }
  };

  const selectedSub = subjects.find((s) => s.id === subjectId);
  const derivedSemester = selectedSub ? selectedSub.semester : null;

  return (
    <div className="space-y-6 w-full max-w-6xl mx-auto animate-fade-in text-left">
      
      {/* Title Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-850 pb-6">
        <div>
          <span className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest">// DOCUMENT_MAPS</span>
          <h2 className="text-3xl font-black text-white tracking-tight uppercase mt-1">Resource Indexer</h2>
          <p className="text-xs text-slate-400 mt-1">Link Syllabus PDFs, Subject notes, and reference keys directly to subject nodes.</p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-650 hover:bg-indigo-600 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer text-xs uppercase tracking-wider border border-indigo-500/30"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Add Resource
        </button>
      </div>

      {/* Main Table view */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Syncing resources directory...</p>
        </div>
      ) : error ? (
        <div className="p-8 bg-rose-950/20 border border-rose-900/35 rounded-2xl text-center max-w-md mx-auto space-y-4 shadow-sm tech-clip">
          <p className="text-rose-400 font-bold text-xs uppercase tracking-wide">⚠️ CONNECTION_ERROR: {error}</p>
          <button
            onClick={loadData}
            className="px-4 py-2 bg-rose-650 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors shadow"
          >
            Retry Handshake
          </button>
        </div>
      ) : resources.length === 0 ? (
        <div className="p-16 text-center bg-slate-900 border border-slate-850 rounded-xl tech-clip shadow-sm max-w-md mx-auto">
          <p className="text-white font-black text-sm uppercase tracking-wider">No resource records committed yet</p>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            {subjects.length === 0 
              ? 'You must register at least one Subject record before mapping resource references.' 
              : 'Click "+ Add Resource" to link your first Google Drive PDF.'}
          </p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-850 rounded-2xl shadow-sm overflow-hidden overflow-x-auto w-full tech-clip">
          <table className="min-w-full divide-y divide-slate-850 text-left text-xs font-medium">
            <thead className="bg-slate-950/50 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-6 py-4">Resource Title</th>
                <th className="px-6 py-4">Subject</th>
                <th className="px-6 py-4">Semester</th>
                <th className="px-6 py-4">Type</th>
                <th className="px-6 py-4">Google Drive Link</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-855 text-slate-300">
              {resources.map((resource) => (
                <tr key={resource.id} className="hover:bg-slate-850/30 transition-colors">
                  <td className="px-6 py-4 font-bold text-white max-w-[200px] truncate uppercase" title={resource.title}>
                    {resource.title}
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-350">
                    {resource.subject?.name || 'Unknown'}
                  </td>
                  <td className="px-6 py-4 text-[10px] font-mono text-slate-400">
                    {resource.subject ? `SEM 0${resource.subject.semester}` : '-'}
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-0.5 bg-indigo-950/50 text-indigo-400 text-[9px] font-mono font-bold rounded border border-indigo-900/30 uppercase tracking-wider">
                      {resource.type}
                    </span>
                  </td>
                  <td className="px-6 py-4 max-w-[150px] truncate text-xs text-indigo-400 font-mono text-[10px]">
                    <a href={resource.fileUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {resource.fileUrl}
                    </a>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      onClick={() => openEditModal(resource)}
                      className="px-3 py-1.5 bg-slate-955 bg-slate-950 hover:bg-slate-855 text-slate-300 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-colors border border-slate-800"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => openDeleteModal(resource)}
                      className="px-3 py-1.5 bg-rose-955 bg-rose-950/20 hover:bg-rose-900/35 text-rose-400 border border-rose-900/30 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-colors"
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
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-800 flex justify-between items-center">
              <h3 className="font-black text-lg text-white uppercase tracking-tight">
                {modalMode === 'create' ? 'Link New Resource' : 'Edit Resource Map'}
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

            {/* Modal Form body */}
            <form onSubmit={handleFormSubmit}>
              <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto pr-1 scrollbar-thin">
                {formError && (
                  <div className="p-3.5 bg-rose-950/20 border border-rose-900/35 rounded-xl text-xs font-bold text-rose-400 text-center animate-shake uppercase tracking-wide">
                    ⚠️ ERROR: {formError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Resource Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Unit 1 Introduction Notes"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Description (Optional)</label>
                  <textarea
                    placeholder="Provide brief details about this document..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={2}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors resize-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Resource Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as ResourceType)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors cursor-pointer"
                  >
                    <option value="NOTES" className="bg-slate-900">Subject Notes (NOTES)</option>
                    <option value="SYLLABUS" className="bg-slate-900">Syllabus PDF (SYLLABUS)</option>
                    <option value="LAB" className="bg-slate-900">Lab Materials/Manuals (LAB)</option>
                    <option value="QUESTION_PAPER" className="bg-slate-900">Exam Question Paper (QUESTION_PAPER)</option>
                    <option value="REFERENCE" className="bg-slate-900">Reference Books/Materials (REFERENCE)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Parent Subject</label>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors cursor-pointer"
                  >
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id} className="bg-slate-900">
                        {sub.name} ({sub.code || 'No Code'}) - Sem {sub.semester}
                      </option>
                    ))}
                  </select>
                </div>

                {derivedSemester && (
                  <div className="p-3 bg-slate-950/40 border border-slate-850 rounded-xl text-xs flex justify-between font-mono text-[10px]">
                    <span className="font-bold text-slate-500 uppercase">Target Semester:</span>
                    <span className="font-bold text-indigo-400">SEMESTER 0{derivedSemester}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Google Drive PDF URL</label>
                  <input
                    type="text"
                    required
                    placeholder="https://drive.google.com/file/d/..."
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>

              {/* Form Actions Footer */}
              <div className="px-6 py-4 bg-slate-950/50 border-t border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-800 text-slate-355 text-slate-300 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-lg text-xs font-bold uppercase tracking-wider shadow border border-indigo-550/20 active:scale-95 transition-all disabled:opacity-50"
                >
                  {submitting ? 'Syncing...' : 'Save Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && resourceToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-955/50 dark:bg-slate-955/80 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden tech-clip">
            {/* Modal Title */}
            <div className="px-6 py-5 border-b border-slate-800">
              <h3 className="font-black text-lg text-rose-500 flex items-center gap-2 leading-none uppercase tracking-tight">
                Purge Resource Map?
              </h3>
            </div>

            {/* Modal warning text */}
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed font-medium">
                Are you sure you want to purge the catalog link reference to <strong className="text-white font-bold">{resourceToDelete.title}</strong>?
              </p>
              <p className="text-[10px] text-slate-500 leading-relaxed border border-slate-800 p-3 bg-slate-950/20 rounded-xl">
                This will only remove the metadata link from this portal directory indexes. The actual PDF source file hosted on external Google Drive servers will NOT be modified.
              </p>
            </div>

            {/* Modal actions */}
            <div className="px-6 py-4 bg-slate-950/50 border-t border-slate-800 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 border border-slate-800 text-slate-300 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-800 transition-colors"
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
