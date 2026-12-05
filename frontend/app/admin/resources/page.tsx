'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '../../../lib/api';
import { Resource, Subject, PaginationMeta, ResourceType } from '../../../types';
import { getResourceMeta, RESOURCE_TYPES, isSafeExternalUrl } from '../../../lib/resourceMeta';

const ADMIN_RESOURCES_PAGE_SIZE = 20;
const inputClass =
  'w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500';

export default function ManageResources() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingResource, setEditingResource] = useState<Resource | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<ResourceType>('NOTES');
  const [subjectId, setSubjectId] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [resourceToDelete, setResourceToDelete] = useState<Resource | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const [resData, subData] = await Promise.all([
        api.getResources({ page: targetPage, limit: ADMIN_RESOURCES_PAGE_SIZE }),
        api.getSubjects(undefined, undefined, { page: 1, limit: 100 }),
      ]);

      if (resData.success && resData.data) {
        setResources(resData.data);
        setPagination(resData.pagination || null);
      } else {
        setError(resData.message || 'Failed to retrieve resources.');
      }

      if (subData.success && subData.data) {
        setSubjects(subData.data);
        setSubjectId((prev) => prev || subData.data?.[0]?.id || '');
      }
    } catch {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadData(page);
    });
    return () => cancelAnimationFrame(id);
  }, [page, loadData]);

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
    setType(resource.type);
    setSubjectId(resource.subjectId);
    setFileUrl(resource.fileUrl);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim() || !fileUrl.trim() || !subjectId) {
      setFormError('Title, Google Drive URL, and Subject are required.');
      return;
    }
    if (!fileUrl.trim().startsWith('https://')) {
      setFormError('Resource URL must start with https://');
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
      const res =
        modalMode === 'create'
          ? await api.createResource(payload)
          : editingResource
            ? await api.updateResource(editingResource.id, payload)
            : { success: false, message: 'No resource selected.' };

      if (res.success) {
        setIsModalOpen(false);
        void loadData(page);
      } else {
        setFormError(res.message || 'Failed to save resource.');
      }
    } catch {
      setFormError('Unable to reach server.');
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
        void loadData(page);
      } else {
        alert(res.message || 'Failed to delete resource.');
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
          <p className="text-xs font-mono text-indigo-400 uppercase tracking-wider">Resources CMS</p>
          <h1 className="text-xl md:text-2xl font-bold text-slate-50 tracking-tight mt-0.5">
            Manage Resources
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
        >
          + Add Resource
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 flex items-center justify-between gap-3">
          <p className="text-xs text-rose-300">{error}</p>
          <button type="button" onClick={() => loadData(page)} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {loading && resources.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-16 rounded-xl bg-[#0f1623] border border-slate-800/80 animate-pulse" />
          ))}
        </div>
      ) : resources.length === 0 ? (
        <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-100">No resources indexed yet</p>
          <p className="text-xs text-slate-400">Click &ldquo;+ Add Resource&rdquo; to link a Google Drive file.</p>
        </div>
      ) : (
        <>
          {/* MOBILE CARDS */}
          <div className="md:hidden space-y-2.5">
            {resources.map((resource) => {
              const meta = getResourceMeta(resource.type);
              return (
                <div
                  key={resource.id}
                  className="rounded-xl bg-[#0f1623] border border-slate-800/80 p-3.5 space-y-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.shortLabel}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {resource.subject ? `Sem ${resource.subject.semester}` : '—'}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-100">{resource.title}</h3>
                    <p className="text-xs text-slate-400 truncate">
                      {resource.subject?.name || 'Unknown subject'}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/70">
                    <a
                      href={isSafeExternalUrl(resource.fileUrl) ? resource.fileUrl : '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] rounded-lg bg-slate-950 border border-slate-800 text-xs font-medium text-indigo-300 flex items-center justify-center"
                    >
                      Open ↗
                    </a>
                    <button
                      type="button"
                      onClick={() => openEditModal(resource)}
                      className="min-h-[38px] rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResourceToDelete(resource);
                        setIsDeleteModalOpen(true);
                      }}
                      className="min-h-[38px] rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-400 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden md:block rounded-2xl bg-[#0f1623] border border-slate-800/80 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 border-b border-slate-800/80 text-slate-400 font-medium">
                <tr>
                  <th className="px-5 py-3.5">Title</th>
                  <th className="px-5 py-3.5">Subject</th>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Link</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {resources.map((resource) => {
                  const meta = getResourceMeta(resource.type);
                  return (
                    <tr key={resource.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-slate-100 max-w-[220px] truncate" title={resource.title}>
                        {resource.title}
                      </td>
                      <td className="px-5 py-3.5 text-slate-300">
                        {resource.subject?.name || 'Unknown'}
                        {resource.subject ? ` (S${resource.subject.semester})` : ''}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeClass}`}>
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <a
                          href={isSafeExternalUrl(resource.fileUrl) ? resource.fileUrl : '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-indigo-400 hover:underline font-mono text-[11px]"
                        >
                          Drive Link ↗
                        </a>
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(resource)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResourceToDelete(resource);
                            setIsDeleteModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 font-medium cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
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
                {modalMode === 'create' ? 'Add Resource' : 'Edit Resource'}
              </h2>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-200 px-2 py-1 cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-5 space-y-3.5 max-h-[75dvh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                  {formError}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Title</label>
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Unit 1 Notes" className={inputClass} />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Description (Optional)</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-indigo-500 resize-none" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Category</label>
                <select value={type} onChange={(e) => setType(e.target.value as ResourceType)} className={inputClass}>
                  {RESOURCE_TYPES.map((rt) => (
                    <option key={rt.key} value={rt.key}>{rt.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Subject</label>
                <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className={inputClass}>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} ({sub.code || 'No Code'}) · Sem {sub.semester}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Google Drive HTTPS URL</label>
                <input type="url" required value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} placeholder="https://drive.google.com/file/d/..." className={inputClass} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="min-h-[40px] px-4 rounded-xl border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
                  {submitting ? 'Saving...' : 'Save Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {isDeleteModalOpen && resourceToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setIsDeleteModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0f1623] border border-rose-500/30 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-rose-400">Delete Resource Link?</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              This removes <strong>{resourceToDelete.title}</strong> from the portal catalog. The external Google Drive file will not be affected.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsDeleteModalOpen(false)} className="min-h-[40px] px-4 rounded-xl border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer">
                Cancel
              </button>
              <button type="button" disabled={deleting} onClick={handleDeleteConfirm} className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
                {deleting ? 'Deleting...' : 'Delete Resource'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
