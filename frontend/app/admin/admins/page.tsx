'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { PaginationMeta } from '../../../types';

interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  role: string;
  createdAt: string;
  updatedAt: string;
}

const ADMINS_PAGE_SIZE = 20;
const inputClass =
  'w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500';

export default function ManageAdminsPage() {
  const { user: currentUser } = useAuth();
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchAdmins = useCallback(async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdmins({ page: targetPage, limit: ADMINS_PAGE_SIZE });
      if (res.success && res.data) {
        setAdmins(res.data);
        setPagination(res.pagination || null);
      } else {
        setError(res.message || 'Failed to fetch administrators.');
      }
    } catch {
      setError('A connection error occurred.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchAdmins(page);
    });
    return () => cancelAnimationFrame(id);
  }, [page, fetchAdmins]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim() || !email.trim() || !password || !confirmPassword) {
      setFormError('Please fill in all fields.');
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setFormLoading(true);
    try {
      const res = await api.createAdmin({ name: fullName.trim(), email: email.trim(), password });
      if (res.success) {
        setFullName('');
        setEmail('');
        setPassword('');
        setConfirmPassword('');
        setShowCreateModal(false);
        void fetchAdmins(page);
      } else {
        setFormError(res.message || 'Failed to create administrator.');
      }
    } catch {
      setFormError('A connection error occurred.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!deleteTarget) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.deleteAdmin(deleteTarget.id);
      if (res.success) {
        setShowDeleteModal(false);
        setDeleteTarget(null);
        void fetchAdmins(page);
      } else {
        setError(res.message || 'Failed to delete administrator.');
      }
    } catch {
      setError('A connection error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div>
          <p className="text-xs font-mono text-indigo-400 uppercase tracking-wider">Operators</p>
          <h1 className="text-xl md:text-2xl font-bold text-slate-50 tracking-tight mt-0.5">
            Manage Administrators
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowCreateModal(true);
          }}
          className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
        >
          + Add Operator
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading && admins.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-xl bg-[#0f1623] border border-slate-800/80 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* MOBILE CARDS */}
          <div className="md:hidden space-y-2.5">
            {admins.map((admin) => {
              const isSelf = currentUser && admin.id === currentUser.id;
              return (
                <div
                  key={admin.id}
                  className="rounded-xl bg-[#0f1623] border border-slate-800/80 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-100 truncate">
                      {admin.name || 'Administrator'}
                    </p>
                    <p className="text-xs font-mono text-slate-400 truncate">{admin.email}</p>
                  </div>
                  {isSelf ? (
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-300 font-mono text-[11px] shrink-0">
                      You
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTarget(admin);
                        setShowDeleteModal(true);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-400 shrink-0 cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden md:block rounded-2xl bg-[#0f1623] border border-slate-800/80 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 border-b border-slate-800/80 text-slate-400 font-medium">
                <tr>
                  <th className="px-5 py-3.5">Full Name</th>
                  <th className="px-5 py-3.5">Email</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Created</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {admins.map((admin) => {
                  const isSelf = currentUser && admin.id === currentUser.id;
                  return (
                    <tr key={admin.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-slate-100">
                        {admin.name || 'Administrator'}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-300">{admin.email}</td>
                      <td className="px-5 py-3.5">
                        <span className="px-2 py-0.5 rounded bg-indigo-500/12 border border-indigo-500/25 font-mono text-[11px] text-indigo-300">
                          {admin.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-400">
                        {new Date(admin.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {isSelf ? (
                          <span className="px-2.5 py-1 rounded bg-indigo-500/12 text-indigo-300 font-mono text-[11px]">
                            Active Session
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(admin);
                              setShowDeleteModal(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 font-medium cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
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

      {/* CREATE MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0f1623] border border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-100">Add Administrator</h2>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-200 px-2 py-1 cursor-pointer">
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-5 space-y-3.5">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                  {formError}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Full Name</label>
                <input type="text" required disabled={formLoading} value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Email</label>
                <input type="email" required disabled={formLoading} value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Password (min 8 chars)</label>
                <input type="password" required disabled={formLoading} value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300 block">Confirm Password</label>
                <input type="password" required disabled={formLoading} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="min-h-[40px] px-4 rounded-xl border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={formLoading} className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
                  {formLoading ? 'Creating...' : 'Create Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {showDeleteModal && deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setShowDeleteModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0f1623] border border-rose-500/30 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-rose-400">Revoke Administrator?</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Revoking <strong>{deleteTarget.name || deleteTarget.email}</strong> immediately invalidates their sessions and deletes the operator account.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowDeleteModal(false)} className="min-h-[40px] px-4 rounded-xl border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleDeleteSubmit} className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer">
                Revoke Access
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
