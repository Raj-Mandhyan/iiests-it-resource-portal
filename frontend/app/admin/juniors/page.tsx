'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../lib/api';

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [selectedJunior, setSelectedJunior] = useState<JuniorUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JuniorUser | null>(null);
  
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchJuniors = async (query = '') => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getJuniors(query);
      if (res.success && res.data) {
        setJuniors(res.data);
      } else {
        setError(res.message || 'Failed to fetch junior users registry.');
      }
    } catch {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJuniors();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchJuniors(searchQuery);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    fetchJuniors('');
  };

  const handleDeleteSubmit = async () => {
    if (!deleteTarget) return;
    setActionError(null);
    setActionSuccess(null);
    setActionLoading(true);

    try {
      const res = await api.deleteJunior(deleteTarget.id);
      if (res.success) {
        setActionSuccess('Junior account deleted successfully.');
        setJuniors(juniors.filter((j) => j.id !== deleteTarget.id));
        setTimeout(() => {
          setDeleteTarget(null);
          setActionSuccess(null);
        }, 1500);
      } else {
        setActionError(res.message || 'Failed to delete junior account.');
      }
    } catch {
      setActionError('Connection to server failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return 'J';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0][0].toUpperCase();
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'Not provided';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderField = (value: string | null | undefined, label: string) => {
    const isProvided = value !== null && value !== undefined && String(value).trim() !== '';
    const displayValue = isProvided ? String(value) : 'Not provided';
    return (
      <div className="space-y-0.5 text-left">
        <span className="font-mono text-[9px] font-bold text-slate-500 uppercase tracking-wider block">{label}:</span>
        <span className={`font-semibold block text-xs ${isProvided ? 'text-slate-200' : 'text-slate-500 italic'}`}>{displayValue}</span>
      </div>
    );
  };

  const renderLinkField = (value: string | null | undefined, label: string) => {
    const isProvided = value !== null && value !== undefined && String(value).trim() !== '';
    return (
      <div className="space-y-0.5 text-left">
        <span className="font-mono text-[9px] font-bold text-slate-500 uppercase tracking-wider block">{label}:</span>
        {isProvided ? (
          <a
            href={String(value).trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-indigo-400 hover:underline block truncate text-xs"
          >
            {String(value).trim()}
          </a>
        ) : (
          <span className="font-semibold text-slate-500 italic block text-xs">Not provided</span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      
      {/* Header Deck */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-slate-850 pb-5">
        <div className="text-left">
          <span className="text-[8px] font-mono font-black text-indigo-400 uppercase tracking-widest leading-none">
            REGISTRY_GATEWAY // SECURE
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight mt-1">
            Manage Juniors Registry
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Inspect profile configurations and moderate incoming IT&apos;30 registered junior users.
          </p>
        </div>
      </div>

      {/* Search Bar Panel */}
      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Name, Email, Hostel, or City..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-800 bg-slate-900 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition-all"
          />
          <svg className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <button
          type="submit"
          className="px-4 py-2 bg-indigo-660 bg-indigo-600 hover:bg-indigo-550 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all duration-150 active:scale-95 cursor-pointer shadow-sm border border-indigo-500/30"
        >
          Search
        </button>
        {searchQuery && (
          <button
            type="button"
            onClick={handleClearSearch}
            className="px-3.5 py-2 border border-slate-800 hover:bg-slate-850 text-slate-350 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors cursor-pointer"
          >
            Clear
          </button>
        )}
      </form>

      {/* Main Table Content */}
      <div className="bg-slate-900 border border-slate-850 shadow-md rounded-2xl overflow-hidden relative">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
            <span className="font-mono text-[9px] font-bold text-slate-550 uppercase tracking-widest">
              QUERYING_REGISTRY_DATABASE...
            </span>
          </div>
        ) : error ? (
          <div className="p-12 text-center text-xs font-bold text-rose-450 uppercase tracking-wider">
            ⚠️ ERROR: {error}
          </div>
        ) : juniors.length === 0 ? (
          <div className="p-16 text-center space-y-2">
            <p className="text-sm font-bold text-white uppercase tracking-tight">No registered juniors found</p>
            <p className="text-xs text-slate-505 text-slate-500 max-w-sm mx-auto">No student records matches the query or database is empty.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-850 bg-slate-955/50 bg-slate-950/50 text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">
                  <th className="p-4 sm:p-5">Junior / Email</th>
                  <th className="p-4 sm:p-5">Phone / Geographics</th>
                  <th className="p-4 sm:p-5">Accommodation</th>
                  <th className="p-4 sm:p-5">Registered Date</th>
                  <th className="p-4 sm:p-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850 text-xs">
                {juniors.map((junior) => (
                  <tr key={junior.id} className="hover:bg-slate-850/30 transition-colors">
                    {/* Column 1: Identity */}
                    <td className="p-4 sm:p-5">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-indigo-950/40 text-indigo-400 font-mono font-bold text-[10px] border border-indigo-850/80">
                          {getInitials(junior.name)}
                        </div>
                        <div className="leading-tight text-left">
                          <span className="font-bold text-white block uppercase tracking-tight text-[13px]">{junior.name || 'Anonymous Junior'}</span>
                          <span className="text-[10px] text-slate-550 block mt-0.5">{junior.email}</span>
                        </div>
                      </div>
                    </td>

                    {/* Column 2: Contacts */}
                    <td className="p-4 sm:p-5 whitespace-nowrap text-left">
                      {junior.juniorProfile ? (
                        <div className="leading-tight">
                          <span className="font-semibold text-slate-200 block">{junior.juniorProfile.phone}</span>
                          <span className="text-[10px] text-slate-500 block mt-0.5">{junior.juniorProfile.city}, {junior.juniorProfile.state}</span>
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">No Profile</span>
                      )}
                    </td>

                    {/* Column 3: Hostel */}
                    <td className="p-4 sm:p-5 whitespace-nowrap text-left">
                      {junior.juniorProfile ? (
                        <div className="leading-tight">
                          {junior.juniorProfile.hostel === 'Day Scholar' ? (
                            <span className="text-slate-500 font-semibold italic text-[11px]">Day Scholar</span>
                          ) : (
                            <>
                              <span className="font-semibold text-slate-200 block">{junior.juniorProfile.hostel}</span>
                              <span className="text-[10px] text-slate-500 block mt-0.5">
                                {junior.juniorProfile.room ? `Room ${junior.juniorProfile.room}` : 'No Room Specified'}
                              </span>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">No Profile</span>
                      )}
                    </td>

                    {/* Column 4: Reg Date */}
                    <td className="p-4 sm:p-5 whitespace-nowrap font-mono text-[10px] text-slate-400">
                      {formatDate(junior.createdAt)}
                    </td>

                    {/* Column 5: Action Triggers */}
                    <td className="p-4 sm:p-5 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setSelectedJunior(junior)}
                          className="px-2.5 py-1.5 bg-slate-950 hover:bg-slate-850 text-slate-300 font-bold rounded-lg text-[10px] uppercase tracking-wider transition-colors cursor-pointer border border-slate-800"
                        >
                          Inspect
                        </button>
                        <button
                          onClick={() => setDeleteTarget(junior)}
                          className="px-2.5 py-1.5 bg-rose-950/20 hover:bg-rose-900/35 text-rose-400 font-bold rounded-lg text-[10px] uppercase tracking-wider transition-colors cursor-pointer border border-rose-900/40"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: DETAILED JUNIOR INSPECTION PROFILE CARD */}
      {selectedJunior && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-955/70 backdrop-blur-sm animate-fade-in"
          onClick={() => setSelectedJunior(null)}
        >
          <div
            className="w-full max-w-2xl bg-slate-900 border border-slate-800 shadow-2xl rounded-3xl p-6 sm:p-8 space-y-6 relative overflow-hidden tech-clip animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Tech tag */}
            <div className="absolute top-4 right-4 text-[7px] font-mono font-black text-indigo-400 uppercase tracking-widest leading-none">
              PROFILE_INSPECTOR // READ_ONLY
            </div>

            <div className="flex items-center gap-3.5 border-b border-slate-800 pb-4 text-left">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-indigo-950/40 text-indigo-400 font-mono font-bold text-xs border border-indigo-850">
                {getInitials(selectedJunior.name)}
              </div>
              <div className="leading-tight">
                <h3 className="text-sm font-black text-white uppercase tracking-tight">
                  {selectedJunior.name || 'Anonymous Junior'}
                </h3>
                <p className="text-[9px] text-slate-500 font-mono font-bold uppercase tracking-wider mt-0.5">
                  ID: {selectedJunior.id}
                </p>
              </div>
              <button
                onClick={() => setSelectedJunior(null)}
                className="ml-auto p-1.5 text-slate-400 hover:text-slate-200 bg-slate-955 bg-slate-950 border border-slate-850 rounded-lg transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Profile Grid Information Sections */}
            <div className="space-y-6 text-xs max-h-[60vh] overflow-y-auto pr-2 scrollbar-thin">
              
              {/* PERSONAL INFORMATION */}
              <div className="space-y-3">
                <h4 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-850 pb-1 text-left">
                  // PERSONAL INFORMATION
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {renderField(selectedJunior.juniorProfile?.fullName || selectedJunior.name, 'Full Name')}
                  {renderField(
                    selectedJunior.juniorProfile?.dateOfBirth 
                      ? new Date(selectedJunior.juniorProfile.dateOfBirth).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric'
                        })
                      : null, 
                    'Date of Birth'
                  )}
                  {renderField(selectedJunior.email, 'Email')}
                  {renderField(selectedJunior.juniorProfile?.phone, 'Phone')}
                  {renderField(selectedJunior.juniorProfile?.city, 'City')}
                  {renderField(selectedJunior.juniorProfile?.state, 'State')}
                </div>
              </div>

              {/* HOSTEL INFORMATION */}
              <div className="space-y-3">
                <h4 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-850 pb-1 text-left">
                  // HOSTEL INFORMATION
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {renderField(selectedJunior.juniorProfile?.hostel, 'Hostel')}
                  {selectedJunior.juniorProfile?.hostel === 'Day Scholar' 
                    ? <div className="space-y-0.5 text-left">
                        <span className="font-mono text-[9px] font-bold text-slate-500 uppercase tracking-wider block">Room Number:</span>
                        <span className="font-semibold block text-xs text-slate-500 italic">Not Applicable</span>
                      </div>
                    : renderField(selectedJunior.juniorProfile?.room, 'Room Number')
                  }
                </div>
              </div>

              {/* ABOUT YOU (hobbies, bio, interests) */}
              <div className="space-y-3">
                <h4 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-850 pb-1 text-left">
                  // BIOGRAPHY & INTERESTS
                </h4>
                <div className="space-y-3">
                  {renderField(selectedJunior.juniorProfile?.interests, 'Interests / Tech focus')}
                  {renderField(selectedJunior.juniorProfile?.bio, 'Bio Statement')}
                  {renderField(selectedJunior.juniorProfile?.hobbies, 'Hobbies')}
                </div>
              </div>

              {/* SOCIAL HANDLES */}
              <div className="space-y-3">
                <h4 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-850 pb-1 text-left">
                  // SOCIAL TERMINALS
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {renderLinkField(selectedJunior.juniorProfile?.github, 'GitHub Profile')}
                  {renderLinkField(selectedJunior.juniorProfile?.linkedin, 'LinkedIn Profile')}
                </div>
              </div>

              {/* REGISTRATION METADATA */}
              <div className="space-y-3">
                <h4 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-850 pb-1 text-left">
                  // REGISTRATION METADATA
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {renderField(formatDate(selectedJunior.createdAt), 'Account Created')}
                  {renderField(formatDate(selectedJunior.juniorProfile?.updatedAt), 'Profile Last Updated')}
                </div>
              </div>

            </div>

            <button
              onClick={() => setSelectedJunior(null)}
              className="w-full py-2.5 px-4 bg-slate-950 hover:bg-slate-850 text-slate-300 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors cursor-pointer border border-slate-850"
            >
              Close Inspector
            </button>
          </div>
        </div>
      )}

      {/* MODAL 2: DELETE CONFIRMATION */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-955/70 backdrop-blur-sm animate-fade-in"
          onClick={() => !actionLoading && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-slate-900 border border-rose-900/40 shadow-2xl rounded-3xl p-6 sm:p-8 space-y-6 relative overflow-hidden tech-clip animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-4 right-4 text-[7px] font-mono font-black text-rose-500 uppercase tracking-widest leading-none">
              REVOCATION_LOCK_ENGAGED // DANGER
            </div>

            <div className="flex items-center gap-3 text-left border-b border-slate-855 pb-4">
              <div className="p-2 bg-rose-950/40 text-rose-455 rounded-lg border border-rose-900/30">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="leading-tight">
                <h3 className="text-sm font-black text-white uppercase tracking-tight">
                  Revoke Portal Access?
                </h3>
                <p className="text-[9px] text-slate-500 font-mono font-bold uppercase tracking-wider mt-0.5">
                  Confirm account termination
                </p>
              </div>
            </div>

            {actionError && (
              <div className="p-3.5 bg-rose-950/20 border border-rose-900/30 rounded-xl text-[11px] font-bold text-rose-400 uppercase tracking-wide text-left">
                ⚠️ FAILURE: {actionError}
              </div>
            )}

            {actionSuccess && (
              <div className="p-3.5 bg-emerald-950/20 border border-emerald-900/35 rounded-xl text-[11px] font-bold text-emerald-450 uppercase tracking-wide text-left">
                ✔ DELETED: {actionSuccess}
              </div>
            )}

            <div className="text-xs text-slate-400 space-y-2 leading-relaxed text-left">
              <p>
                Are you sure you want to permanently delete the junior portal account for{' '}
                <strong className="text-white font-bold uppercase">{deleteTarget.name}</strong> ({deleteTarget.email})?
              </p>
              <p className="text-[10px] font-mono text-rose-500 font-bold uppercase">
                ⚠️ WARNING: This will immediately delete their student profile card, invalidate any active login sessions, and erase their onboarding credentials. This action is irreversible.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-3 bg-slate-950 hover:bg-slate-850 text-slate-350 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors cursor-pointer border border-slate-855"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleDeleteSubmit}
                className="flex-1 py-3 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all active:scale-95 cursor-pointer shadow-md border border-rose-550/20"
              >
                {actionLoading ? 'Terminating...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
