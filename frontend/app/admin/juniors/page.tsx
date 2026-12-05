'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '../../../lib/api';
import { PaginationMeta } from '../../../types';
import { getUserInitials, isSafeExternalUrl } from '../../../lib/resourceMeta';

const ADMIN_JUNIORS_PAGE_SIZE = 20;

interface JuniorUser {
  id: string;
  gsuiteEmail: string;
  email: string;
  role: string;
  name: string | null;
  createdAt: string;
  juniorProfile: {
    fullName: string;
    phone: string;
    city: string;
    state: string;
    hostel: string;
    room: string | null;
    hobbies: string;
    bio: string | null;
    interests: string | null;
    github: string | null;
    linkedin: string | null;
    dateOfBirth?: string | null;
    personalEmail?: string | null;
    photoDriveLink?: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;
}

export default function ManageJuniorsPage() {
  const [juniors, setJuniors] = useState<JuniorUser[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [activeSearch, setActiveSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedJunior, setSelectedJunior] = useState<JuniorUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JuniorUser | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchJuniors = useCallback(async (query = activeSearch, targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getJuniors(query, {
        page: targetPage,
        limit: ADMIN_JUNIORS_PAGE_SIZE,
      });
      if (res.success && res.data) {
        setJuniors(res.data);
        setPagination(res.pagination || null);
      } else {
        setError(res.message || 'Failed to fetch juniors registry.');
      }
    } catch {
      setError('A connection error occurred.');
    } finally {
      setLoading(false);
    }
  }, [activeSearch, page]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void fetchJuniors(activeSearch, page);
    });
    return () => cancelAnimationFrame(id);
  }, [activeSearch, page, fetchJuniors]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setActiveSearch(searchQuery);
  };

  const handleDeleteSubmit = async () => {
    if (!deleteTarget) return;
    setActionError(null);
    setActionLoading(true);
    try {
      const res = await api.deleteJunior(deleteTarget.id);
      if (res.success) {
        setJuniors((prev) => prev.filter((j) => j.id !== deleteTarget.id));
        setDeleteTarget(null);
      } else {
        setActionError(res.message || 'Failed to delete junior account.');
      }
    } catch {
      setActionError('Connection to server failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const renderLink = (value: string | null | undefined, label: string) => {
    const trimmed = value?.trim() || '';
    return (
      <div className="space-y-0.5">
        <span className="text-[11px] text-slate-400 block">{label}</span>
        {isSafeExternalUrl(trimmed) ? (
          <a
            href={trimmed}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-indigo-400 hover:underline break-all"
          >
            {trimmed}
          </a>
        ) : trimmed ? (
          <span className="text-xs text-amber-400">Unsafe URL blocked</span>
        ) : (
          <span className="text-xs text-slate-500">Not provided</span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-slate-800/80">
        <p className="text-xs font-mono text-indigo-400 uppercase tracking-wider">Student Registry</p>
        <h1 className="text-xl md:text-2xl font-bold text-slate-50 tracking-tight mt-0.5">
          Manage Juniors
        </h1>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by name, email, hostel, or city..."
          className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#0f1623] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
        >
          Search
        </button>
        {activeSearch && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveSearch('');
              setPage(1);
            }}
            className="h-10 px-3 rounded-xl bg-[#0f1623] border border-slate-800 text-xs text-slate-300 shrink-0 cursor-pointer"
          >
            Clear
          </button>
        )}
      </form>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading && juniors.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-18 rounded-xl bg-[#0f1623] border border-slate-800/80 animate-pulse" />
          ))}
        </div>
      ) : juniors.length === 0 ? (
        <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-10 text-center text-sm text-slate-400">
          No registered juniors found.
        </div>
      ) : (
        <>
          {/* MOBILE MANAGEMENT CARDS */}
          <div className="md:hidden space-y-2.5">
            {juniors.map((junior) => (
              <div
                key={junior.id}
                className="rounded-xl bg-[#0f1623] border border-slate-800/80 p-3.5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {getUserInitials(junior.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-100 truncate">
                      {junior.name || 'Junior Student'}
                    </p>
                    <p className="text-xs font-mono text-slate-400 truncate">{junior.email}</p>
                  </div>
                </div>

                {junior.juniorProfile && (
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                      {junior.juniorProfile.hostel}
                      {junior.juniorProfile.room ? ` · ${junior.juniorProfile.room}` : ''}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                      {junior.juniorProfile.city}, {junior.juniorProfile.state}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/70">
                  <button
                    type="button"
                    onClick={() => setSelectedJunior(junior)}
                    className="min-h-[38px] rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(junior)}
                    className="min-h-[38px] rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-400 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden md:block rounded-2xl bg-[#0f1623] border border-slate-800/80 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 border-b border-slate-800/80 text-slate-400 font-medium">
                <tr>
                  <th className="px-5 py-3.5">Student</th>
                  <th className="px-5 py-3.5">Contact</th>
                  <th className="px-5 py-3.5">Hostel</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {juniors.map((junior) => (
                  <tr key={junior.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-100">{junior.name || 'Junior'}</p>
                      <p className="font-mono text-[11px] text-slate-400">{junior.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-300">
                      {junior.juniorProfile ? (
                        <>
                          <p>{junior.juniorProfile.phone}</p>
                          <p className="text-[11px] text-slate-400">
                            {junior.juniorProfile.city}, {junior.juniorProfile.state}
                          </p>
                        </>
                      ) : (
                        <span className="text-slate-500">No Profile</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-300">
                      {junior.juniorProfile ? (
                        junior.juniorProfile.hostel === 'Day Scholar' ? (
                          <span className="text-slate-400">Day Scholar</span>
                        ) : (
                          <>
                            <p>{junior.juniorProfile.hostel}</p>
                            <p className="text-[11px] text-slate-400">
                              Room {junior.juniorProfile.room || '—'}
                            </p>
                          </>
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedJunior(junior)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium cursor-pointer"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(junior)}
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

      {/* INSPECTOR MODAL */}
      {selectedJunior && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setSelectedJunior(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-[#0f1623] border border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  {selectedJunior.name || 'Student Profile'}
                </h2>
                <p className="text-xs font-mono text-slate-400">{selectedJunior.email}</p>
              </div>
              <button type="button" onClick={() => setSelectedJunior(null)} className="text-slate-400 hover:text-slate-200 px-2 py-1 cursor-pointer">
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70dvh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <span className="text-[11px] text-slate-400 block">Personal Email</span>
                  <span className="text-slate-200 break-all">{selectedJunior.juniorProfile?.personalEmail || 'Not provided'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Phone</span>
                  <span className="text-slate-200">{selectedJunior.juniorProfile?.phone || 'Not provided'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Location</span>
                  <span className="text-slate-200">
                    {selectedJunior.juniorProfile
                      ? `${selectedJunior.juniorProfile.city}, ${selectedJunior.juniorProfile.state}`
                      : 'Not provided'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Hostel / Room</span>
                  <span className="text-slate-200">
                    {selectedJunior.juniorProfile?.hostel || 'Not provided'}
                    {selectedJunior.juniorProfile?.room ? ` · Room ${selectedJunior.juniorProfile.room}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Hobbies</span>
                  <span className="text-slate-200">{selectedJunior.juniorProfile?.hobbies || 'Not provided'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Interests</span>
                  <span className="text-slate-200">{selectedJunior.juniorProfile?.interests || 'Not provided'}</span>
                </div>
                {renderLink(selectedJunior.juniorProfile?.github, 'GitHub')}
                {renderLink(selectedJunior.juniorProfile?.linkedin, 'LinkedIn')}
              </div>
              {selectedJunior.juniorProfile?.bio && (
                <div>
                  <span className="text-[11px] text-slate-400 block">Bio</span>
                  <p className="text-slate-200 mt-0.5 leading-relaxed">{selectedJunior.juniorProfile.bio}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => !actionLoading && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0f1623] border border-rose-500/30 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-rose-400">Delete Student Account?</h2>
            {actionError && <p className="text-xs text-rose-300">{actionError}</p>}
            <p className="text-xs text-slate-300 leading-relaxed">
              This permanently removes <strong>{deleteTarget.name || deleteTarget.email}</strong>, revokes active sessions, and deletes their profile record.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" disabled={actionLoading} onClick={() => setDeleteTarget(null)} className="min-h-[40px] px-4 rounded-xl border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer">
                Cancel
              </button>
              <button type="button" disabled={actionLoading} onClick={handleDeleteSubmit} className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
                {actionLoading ? 'Deleting...' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
