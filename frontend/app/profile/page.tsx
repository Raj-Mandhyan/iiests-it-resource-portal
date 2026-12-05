'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import {
  getDirectDriveLink,
  getUserInitials,
  isSafeExternalUrl,
} from '../../lib/resourceMeta';

interface ProfileData {
  id: string;
  userId: string;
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
  personalEmail: string | null;
  photoDriveLink: string | null;
  createdAt: string;
  user: {
    id: string;
    email: string;
    gsuiteEmail: string;
    role: string;
    createdAt: string;
  };
}

const HOSTELS = [
  'H-7',
  'H-8',
  'H-9',
  'H-10',
  'H-11',
  'Nivedita Hall of Residence',
  'Day Scholar',
];

const inputClass =
  'w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15';

export default function Profile() {
  const router = useRouter();
  const { setUser, clearSession } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Mobile section tabs keep smartphone screens compact without excessive vertical scroll
  const [mobileTab, setMobileTab] = useState<'overview' | 'edit' | 'security'>('overview');

  // Desktop edit toggle
  const [isEditing, setIsEditing] = useState(false);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editLoading, setEditLoading] = useState(false);

  // Editable fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [hostel, setHostel] = useState('Day Scholar');
  const [room, setRoom] = useState('');
  const [hobbies, setHobbies] = useState('');
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState('');
  const [github, setGithub] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [photoDriveLink, setPhotoDriveLink] = useState('');

  // Password Change
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const initializeEditFields = (data: ProfileData) => {
    setFullName(data.fullName);
    setPhone(data.phone);
    setCity(data.city);
    setState(data.state);
    setHostel(data.hostel || 'Day Scholar');
    setRoom(data.room || '');
    setHobbies(data.hobbies);
    setBio(data.bio || '');
    setInterests(data.interests || '');
    setGithub(data.github || '');
    setLinkedin(data.linkedin || '');
    setDateOfBirth(data.dateOfBirth ? data.dateOfBirth.split('T')[0] : '');
    setPersonalEmail(data.personalEmail || '');
    setPhotoDriveLink(data.photoDriveLink || '');
  };

  useEffect(() => {
    const controller = new AbortController();
    const fetchProfile = async () => {
      try {
        const res = await api.getProfile(controller.signal);
        if (controller.signal.aborted) return;
        if (res.success && res.data) {
          setProfile(res.data);
          initializeEditFields(res.data);
        } else {
          if (res.status === 401) clearSession();
          router.push('/login');
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError('Failed to load profile details.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    fetchProfile();
    return () => controller.abort();
  }, [clearSession, router]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setEditSuccess(null);

    if (fullName.trim().length < 2) {
      setEditError('Full Name must be at least 2 characters.');
      return;
    }
    if (!/^\+?[0-9\s\-()]{10,20}$/.test(phone.trim())) {
      setEditError('Please provide a valid phone number (10-20 digits).');
      return;
    }
    if (!city.trim() || !state.trim() || !dateOfBirth) {
      setEditError('City, State, and Date of Birth are required.');
      return;
    }
    const dobDate = new Date(dateOfBirth);
    if (isNaN(dobDate.getTime()) || dobDate > new Date()) {
      setEditError('Please enter a valid Date of Birth.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail.trim())) {
      setEditError('Please provide a valid personal email.');
      return;
    }
    if (hostel !== 'Day Scholar' && room.trim() === '') {
      setEditError('Room Number is required for hostel residents.');
      return;
    }
    if (!hobbies.trim()) {
      setEditError('Hobbies cannot be empty.');
      return;
    }
    if (github.trim() && !isSafeExternalUrl(github)) {
      setEditError('GitHub URL must start with http:// or https://.');
      return;
    }
    if (linkedin.trim() && !isSafeExternalUrl(linkedin)) {
      setEditError('LinkedIn URL must start with http:// or https://.');
      return;
    }

    setEditLoading(true);
    try {
      const res = await api.updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        state: state.trim(),
        hostel: hostel.trim(),
        room: hostel === 'Day Scholar' ? null : room.trim(),
        hobbies: hobbies.trim(),
        dateOfBirth,
        bio: bio.trim() !== '' ? bio.trim() : null,
        interests: interests.trim() !== '' ? interests.trim() : null,
        github: github.trim() !== '' ? github.trim() : null,
        linkedin: linkedin.trim() !== '' ? linkedin.trim() : null,
        personalEmail: personalEmail.toLowerCase().trim(),
        photoDriveLink: photoDriveLink.trim(),
      });

      if (res.success && res.data) {
        setProfile(res.data);
        setUser((prev) => (prev ? { ...prev, name: res.data.fullName } : prev));
        setEditSuccess('Profile updated successfully.');
        setIsEditing(false);
        setMobileTab('overview');
      } else {
        setEditError(res.message || 'Failed to update profile.');
      }
    } catch {
      setEditError('Connection to server failed.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordLoading(true);
    try {
      const res = await api.changePassword({
        currentPassword,
        newPassword,
        confirmNewPassword,
      });
      if (res.success) {
        setPasswordSuccess('Password updated and previous sessions revoked.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      } else {
        setPasswordError(res.message || 'Failed to update password.');
      }
    } catch {
      setPasswordError('Connection to server failed.');
    } finally {
      setPasswordLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center py-20">
        <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <p className="text-sm text-rose-400">{error || 'Profile unavailable.'}</p>
      </div>
    );
  }

  const editFormContent = (
    <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <h2 className="text-base font-semibold text-slate-100">Edit Profile Details</h2>
        <button
          type="button"
          onClick={() => {
            setIsEditing(false);
            setMobileTab('overview');
          }}
          className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          Cancel
        </button>
      </div>

      {editError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
          {editError}
        </div>
      )}

      <form onSubmit={handleUpdateProfile} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Full Name</label>
            <input type="text" required disabled={editLoading} value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Date of Birth</label>
            <input type="date" required disabled={editLoading} value={dateOfBirth} max={new Date().toISOString().split('T')[0]} onChange={(e) => setDateOfBirth(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Phone</label>
            <input type="tel" required disabled={editLoading} value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Personal Email</label>
            <input type="email" required disabled={editLoading} value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">City</label>
            <input type="text" required disabled={editLoading} value={city} onChange={(e) => setCity(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">State</label>
            <input type="text" required disabled={editLoading} value={state} onChange={(e) => setState(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Hostel</label>
            <select required disabled={editLoading} value={hostel} onChange={(e) => setHostel(e.target.value)} className={inputClass}>
              {HOSTELS.map((h) => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
          </div>
          {hostel !== 'Day Scholar' && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300 block">Room Number</label>
              <input type="text" required disabled={editLoading} value={room} onChange={(e) => setRoom(e.target.value)} className={inputClass} />
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Hobbies</label>
            <input type="text" required disabled={editLoading} value={hobbies} onChange={(e) => setHobbies(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Tech Interests</label>
            <input type="text" disabled={editLoading} value={interests} onChange={(e) => setInterests(e.target.value)} className={inputClass} />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Short Bio</label>
            <textarea rows={2} disabled={editLoading} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-indigo-500 resize-none" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">GitHub URL</label>
            <input type="url" disabled={editLoading} value={github} onChange={(e) => setGithub(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">LinkedIn URL</label>
            <input type="url" disabled={editLoading} value={linkedin} onChange={(e) => setLinkedin(e.target.value)} className={inputClass} />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Photo Google Drive Link</label>
            <input type="url" required disabled={editLoading} value={photoDriveLink} onChange={(e) => setPhotoDriveLink(e.target.value)} className={inputClass} />
          </div>
        </div>

        <button
          type="submit"
          disabled={editLoading}
          className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
        >
          {editLoading ? 'Saving changes...' : 'Save Changes'}
        </button>
      </form>
    </div>
  );

  const securityFormContent = (
    <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-5 sm:p-6 space-y-4">
      <div className="border-b border-slate-800/80 pb-3">
        <h2 className="text-base font-semibold text-slate-100">Change Password</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Updating your password automatically revokes older sessions on other devices.
        </p>
      </div>

      {passwordSuccess && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
          {passwordSuccess}
        </div>
      )}
      {passwordError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
          {passwordError}
        </div>
      )}

      <form onSubmit={handleChangePassword} className="space-y-3.5">
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-300 block">Current Password</label>
          <input
            type="password"
            autoComplete="current-password"
            required
            disabled={passwordLoading}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">New Password</label>
            <input
              type="password"
              autoComplete="new-password"
              required
              disabled={passwordLoading}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 6 characters"
              className={inputClass}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300 block">Confirm New Password</label>
            <input
              type="password"
              autoComplete="new-password"
              required
              disabled={passwordLoading}
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Repeat password"
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={passwordLoading}
          className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
        >
          {passwordLoading ? 'Updating password...' : 'Update Password'}
        </button>
      </form>
    </div>
  );

  const identityCard = (
    <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col items-center text-center space-y-3">
        <div className="relative w-20 h-20 rounded-2xl bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300 font-mono text-xl font-bold overflow-hidden">
          {profile.photoDriveLink && getDirectDriveLink(profile.photoDriveLink) ? (
            <>
              <img
                src={getDirectDriveLink(profile.photoDriveLink) || ''}
                alt={profile.fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <span className="absolute inset-0 flex items-center justify-center -z-10">
                {getUserInitials(profile.fullName)}
              </span>
            </>
          ) : (
            getUserInitials(profile.fullName)
          )}
        </div>

        <div>
          <h1 className="text-lg font-bold text-slate-50">{profile.fullName}</h1>
          <p className="text-xs font-mono text-slate-400 mt-0.5">
            {profile.user.role} · IT&apos;30 Batch
          </p>
        </div>
      </div>

      <dl className="divide-y divide-slate-800/70 text-xs">
        {[
          ['G-Suite Email', profile.user.gsuiteEmail || profile.user.email],
          ['Personal Email', profile.personalEmail || '—'],
          [
            'Date of Birth',
            profile.dateOfBirth
              ? new Date(profile.dateOfBirth).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })
              : '—',
          ],
          ['Phone', profile.phone],
          ['Location', `${profile.city}, ${profile.state}`],
          [
            'Hostel',
            profile.hostel === 'Day Scholar'
              ? 'Day Scholar'
              : `${profile.hostel}${profile.room ? ` · Room ${profile.room}` : ''}`,
          ],
        ].map(([label, val]) => (
          <div key={label} className="py-2.5 flex items-start justify-between gap-3">
            <dt className="text-slate-400 shrink-0">{label}</dt>
            <dd className="text-slate-100 font-medium text-right break-all">{val}</dd>
          </div>
        ))}
      </dl>

      {(profile.interests || profile.hobbies || profile.bio) && (
        <div className="space-y-2.5 pt-2 border-t border-slate-800/70 text-xs">
          {profile.interests && (
            <div>
              <span className="text-slate-400 block">Tech Focus</span>
              <span className="text-indigo-300 font-medium">{profile.interests}</span>
            </div>
          )}
          {profile.hobbies && (
            <div>
              <span className="text-slate-400 block">Hobbies</span>
              <span className="text-slate-200">{profile.hobbies}</span>
            </div>
          )}
          {profile.bio && (
            <div>
              <span className="text-slate-400 block">Bio</span>
              <p className="text-slate-300 leading-relaxed mt-0.5">{profile.bio}</p>
            </div>
          )}
        </div>
      )}

      {(isSafeExternalUrl(profile.github) || isSafeExternalUrl(profile.linkedin)) && (
        <div className="pt-3 border-t border-slate-800/70 flex items-center justify-center gap-3">
          {isSafeExternalUrl(profile.github) && profile.github && (
            <a
              href={profile.github}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-300 hover:text-white"
            >
              GitHub ↗
            </a>
          )}
          {isSafeExternalUrl(profile.linkedin) && profile.linkedin && (
            <a
              href={profile.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-300 hover:text-indigo-300"
            >
              LinkedIn ↗
            </a>
          )}
        </div>
      )}

      {/* Desktop Edit Toggle */}
      <button
        type="button"
        onClick={() => {
          setIsEditing((v) => !v);
          setEditError(null);
          setEditSuccess(null);
        }}
        className="hidden lg:flex w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 items-center justify-center cursor-pointer"
      >
        {isEditing ? 'Close Edit Form' : 'Edit Profile Details'}
      </button>
    </div>
  );

  return (
    <div className="flex-1 max-w-5xl mx-auto w-full px-3.5 sm:px-6 lg:px-8 py-4 md:py-10 space-y-5">
      {editSuccess && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-medium text-emerald-300">
          {editSuccess}
        </div>
      )}

      {/* MOBILE TAB SWITCHER (Compact zero-bloat profile navigation) */}
      <div className="lg:hidden grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0f1623] border border-slate-800/80">
        {([
          ['overview', 'Profile'],
          ['edit', 'Edit Info'],
          ['security', 'Security'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMobileTab(key)}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobileTab === key
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* MOBILE TABBED CONTENT */}
      <div className="lg:hidden">
        {mobileTab === 'overview' && identityCard}
        {mobileTab === 'edit' && editFormContent}
        {mobileTab === 'security' && securityFormContent}
      </div>

      {/* DESKTOP TWO-COLUMN LAYOUT */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5">{identityCard}</div>
        <div className="lg:col-span-7 space-y-6">
          {isEditing && editFormContent}
          {securityFormContent}
        </div>
      </div>
    </div>
  );
}
