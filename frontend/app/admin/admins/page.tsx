'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../lib/api';

interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  role: string;
  createdAt: string;
  updatedAt: string;
}

export default function ManageAdminsPage() {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [currentUser, setCurrentUser] = useState<{ id: string; email: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const fetchAdminsAndMe = async () => {
    setLoading(true);
    setError(null);
    try {
      const [adminsRes, meRes] = await Promise.all([api.getAdmins(), api.getMe()]);
      if (adminsRes.success && adminsRes.data) {
        setAdmins(adminsRes.data);
      } else {
        setError(adminsRes.message || 'Failed to fetch administrator list.');
      }
      if (meRes.success && meRes.data) {
        setCurrentUser(meRes.data);
      }
    } catch (err) {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminsAndMe();
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    // Client-side validation
    if (!fullName || !email || !password || !confirmPassword) {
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
      const res = await api.createAdmin({ name: fullName, email, password });
      if (res.success) {
        setFormSuccess('Administrator account created successfully.');
        setFullName('');
        setEmail('');
        setPassword('');
        setConfirmPassword('');
        await fetchAdminsAndMe();
        setTimeout(() => {
          setShowCreateModal(false);
          setFormSuccess(null);
        }, 1500);
      } else {
        setFormError(res.message || 'Failed to create administrator.');
      }
    } catch (err) {
      setFormError('A connection error occurred. Please try again.');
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
        await fetchAdminsAndMe();
      } else {
        setError(res.message || 'Failed to delete administrator.');
      }
    } catch (err) {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 w-full max-w-6xl mx-auto animate-fade-in text-left">
      {/* Title Block */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-850 pb-6">
        <div>
          <span className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest">
            AUTHENTICATED_OPERATORS
          </span>
          <h2 className="text-3xl font-black text-white tracking-tight uppercase mt-1">
            Operator Management
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Create, view, and manage administrator accounts authorized to commit catalog updates.
          </p>
        </div>
        <button
          onClick={() => {
            setFormError(null);
            setFormSuccess(null);
            setShowCreateModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-650 hover:bg-indigo-600 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer text-xs uppercase tracking-wider border border-indigo-500/30"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Add Operator
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-rose-955 bg-rose-950/20 border border-rose-900/35 rounded-xl text-center max-w-xl mx-auto space-y-3 animate-shake">
          <p className="text-rose-450 dark:text-rose-450 font-bold text-xs uppercase tracking-wide">⚠️ CONNECTION_ERROR: {error}</p>
          <button
            onClick={fetchAdminsAndMe}
            className="px-3.5 py-1.5 bg-rose-650 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors"
          >
            Retry Handshake
          </button>
        </div>
      )}

      {/* Main List Table */}
      {loading && admins.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Syncing operators list...</p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-850 shadow-sm rounded-2xl overflow-hidden tech-clip">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-950/50 border-b border-slate-850 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="px-6 py-4">Full Name</th>
                  <th className="px-6 py-4">Operator Email</th>
                  <th className="px-6 py-4">System Role</th>
                  <th className="px-6 py-4">Authorization Date</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850 text-slate-300 font-medium">
                {admins.map((admin) => {
                  const isSelf = currentUser && admin.id === currentUser.id;
                  return (
                    <tr key={admin.id} className="hover:bg-slate-850/30 transition-colors">
                      <td className="px-6 py-4 font-bold text-white uppercase">{admin.name || 'SYSTEM_OPERATOR'}</td>
                      <td className="px-6 py-4 font-mono text-[11px] text-slate-400">{admin.email}</td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-mono font-bold bg-indigo-950/50 text-indigo-400 border border-indigo-900/30 uppercase tracking-widest">
                          {admin.role}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500">
                        {new Date(admin.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        }).toUpperCase()}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {isSelf ? (
                          <span className="text-[8px] font-mono font-black text-indigo-400 uppercase tracking-widest bg-indigo-950/50 px-2 py-1 rounded border border-indigo-900/30">
                            Active Shell
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              setDeleteTarget(admin);
                              setShowDeleteModal(true);
                            }}
                            className="px-3 py-1.5 bg-rose-950/20 hover:bg-rose-900/35 text-rose-400 border border-rose-900/30 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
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
        </div>
      )}

      {/* CREATE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 shadow-2xl rounded-2xl p-6 space-y-6 tech-clip">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3.5">
              <h3 className="text-lg font-black text-white uppercase tracking-tight">
                Add Operator Account
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-955 bg-rose-950/20 border border-rose-900/30 rounded-xl text-xs font-bold text-rose-400 text-center animate-shake uppercase tracking-wide">
                ⚠️ ERROR: {formError}
              </div>
            )}

            {formSuccess && (
              <div className="p-3 bg-emerald-955 bg-emerald-950/20 border border-emerald-900/30 rounded-xl text-xs font-bold text-emerald-400 text-center uppercase tracking-wide">
                SUCCESS: {formSuccess}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest text-left">
                  Operator Full Name
                </label>
                <input
                  type="text"
                  required
                  disabled={formLoading}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest text-left">
                  Operator Email
                </label>
                <input
                  type="email"
                  required
                  disabled={formLoading}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@portal.ac"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest text-left">
                  Operator Key Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={formLoading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest text-left">
                  Confirm Key Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    disabled={formLoading}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 px-4 border border-slate-800 text-slate-350 font-bold rounded-xl hover:bg-slate-950 transition-colors cursor-pointer text-xs uppercase tracking-wider text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-550 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 disabled:opacity-50 text-xs uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2 border border-indigo-550/20"
                >
                  {formLoading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Creating...</span>
                    </>
                  ) : (
                    'Add'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {showDeleteModal && deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 shadow-2xl rounded-2xl p-6 space-y-6 tech-clip">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-2.5 bg-rose-950/45 rounded-xl border border-rose-900/30">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h3 className="text-lg font-black text-white uppercase tracking-tight">
                Revoke Operator?
              </h3>
            </div>

            <div className="space-y-3 text-xs text-slate-400 font-medium text-left">
              <p className="leading-relaxed">
                Are you sure you want to revoke the administrative access token for{' '}
                <strong className="text-white font-bold">{deleteTarget.name || deleteTarget.email}</strong>?
              </p>
              <p className="text-[10px] text-rose-400 font-semibold leading-relaxed border border-rose-900/30 p-3 bg-rose-950/10 rounded-xl">
                ⚠️ REVOCATION IS PERMANENT: The operator will be locked out immediately and all administrative credentials will be deleted from the database.
              </p>
            </div>

            <div className="flex gap-3 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteTarget(null);
                }}
                className="flex-1 py-2.5 px-4 border border-slate-800 text-slate-350 font-bold rounded-xl hover:bg-slate-950 transition-colors cursor-pointer text-xs uppercase tracking-wider text-center"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteSubmit}
                className="flex-1 py-2.5 px-4 bg-rose-650 hover:bg-rose-600 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 text-xs uppercase tracking-wider cursor-pointer text-center border border-rose-550/20"
              >
                Revoke Access
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
