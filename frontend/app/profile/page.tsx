'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../lib/api';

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

const getDirectDriveLink = (url?: string | null) => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'drive.google.com') {
      const match = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        return `https://drive.google.com/uc?export=view&id=${match[1]}`;
      }
      const id = parsed.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/uc?export=view&id=${id}`;
      }
    }
    return url;
  } catch {
    return null;
  }
};

export default function Profile() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Mode State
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

  // Password Change State
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const fetchProfile = async () => {
    try {
      const res = await api.getProfile();
      if (res.success && res.data) {
        setProfile(res.data);
        initializeEditFields(res.data);
      } else {
        router.push('/login');
      }
    } catch {
      setError('Failed to fetch profile details.');
    } finally {
      setLoading(false);
    }
  };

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
    fetchProfile();
  }, []);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setEditSuccess(null);

    // Validation
    if (fullName.trim().length < 2) {
      setEditError('Full Name must be at least 2 characters.');
      return;
    }

    const phoneRegex = /^\+?[0-9\s\-()]{10,20}$/;
    if (!phoneRegex.test(phone.trim())) {
      setEditError('Please provide a valid phone number (10-20 digits).');
      return;
    }

    if (city.trim() === '') {
      setEditError('City cannot be empty.');
      return;
    }

    if (state.trim() === '') {
      setEditError('State cannot be empty.');
      return;
    }

    if (!dateOfBirth) {
      setEditError('Date of Birth is required.');
      return;
    }

    const dobDate = new Date(dateOfBirth);
    if (isNaN(dobDate.getTime())) {
      setEditError('Invalid Date of Birth format.');
      return;
    }

    if (dobDate > new Date()) {
      setEditError('Date of Birth cannot be in the future.');
      return;
    }

    const birthYear = dobDate.getFullYear();
    if (birthYear < 1900 || birthYear > new Date().getFullYear() - 10) {
      setEditError('Please provide a realistic Date of Birth.');
      return;
    }

    if (personalEmail.trim() === '') {
      setEditError('Personal email cannot be empty.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(personalEmail)) {
      setEditError('Please provide a valid personal email.');
      return;
    }

    if (photoDriveLink.trim() === '') {
      setEditError('Photo G-Drive link cannot be empty.');
      return;
    }

    const isValidGoogleDriveUrl = (url: string): boolean => {
      try {
        const parsed = new URL(url);
        return (
          (parsed.hostname === 'drive.google.com' || parsed.hostname === 'docs.google.com') &&
          (parsed.pathname.includes('/file/d/') || parsed.pathname.includes('/open') || parsed.pathname.includes('/d/'))
        );
      } catch {
        return false;
      }
    };

    if (!isValidGoogleDriveUrl(photoDriveLink)) {
      setEditError('Please provide a valid Google Drive URL for your photo.');
      return;
    }

    if (hobbies.trim() === '') {
      setEditError('Hobbies list cannot be empty.');
      return;
    }

    if (hostel === '') {
      setEditError('Please select a Hostel or Day Scholar.');
      return;
    }

    if (hostel !== 'Day Scholar') {
      if (room.trim() === '') {
        setEditError('Room Number is required for hostel residents.');
        return;
      }
    }

    const validateUrl = (urlStr: string, fieldName: string): boolean => {
      if (urlStr.trim() !== '') {
        try {
          new URL(urlStr.trim());
        } catch {
          setEditError(`Invalid URL format for ${fieldName}. Make sure it starts with http:// or https://`);
          return false;
        }
      }
      return true;
    };

    if (!validateUrl(github, 'GitHub URL')) return;
    if (!validateUrl(linkedin, 'LinkedIn URL')) return;

    setEditLoading(true);

    const payload = {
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
    };

    try {
      const res = await api.updateProfile(payload);
      if (res.success && res.data) {
        setProfile(res.data);
        setEditSuccess('Profile details updated successfully.');
        setIsEditing(false);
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
        setPasswordSuccess('Password changed successfully.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      } else {
        setPasswordError(res.message || 'Failed to change password. Please verify current password.');
      }
    } catch {
      setPasswordError('Connection to server failed.');
    } finally {
      setPasswordLoading(false);
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0][0].toUpperCase();
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center py-24 bg-slate-955 bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-widest">
            AUTHENTICATING_DECRYPTING_SESSION...
          </span>
        </div>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="flex-1 py-12 px-4 sm:px-6 lg:px-8 bg-slate-955 bg-slate-950 transition-colors duration-300 relative overflow-hidden bg-tech-dots min-h-[calc(100vh-4rem)]">
      
      {/* Background glow layer */}
      <div className="absolute top-24 left-1/2 -translate-x-1/2 w-full max-w-4xl h-96 opacity-10 pointer-events-none z-0">
        <div className="absolute inset-0 rounded-full bg-indigo-500 blur-[120px]" />
      </div>

      <div className="max-w-4xl mx-auto space-y-8 relative z-10">
        
        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* LEFT PANEL: PREMIUM PERSONAL IT IDENTITY CARD */}
          <div className="lg:col-span-5 space-y-6">
            
            <div className="bg-slate-900 border border-slate-800 shadow-xl rounded-3xl p-6 relative overflow-hidden tech-clip group">
              <div className="absolute top-0 left-0 w-full h-[3px] bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-500" />
              
              <div className="absolute top-4 right-4 text-[7px] font-mono font-black text-indigo-400 uppercase tracking-widest leading-none">
                IT_IDENTITY_DECK // V0.1
              </div>

              {/* Avatar Initial Ring */}
              <div className="flex flex-col items-center text-center mt-6 space-y-4">
                <div className="relative">
                  <div className="flex items-center justify-center w-20 h-20 rounded-full bg-indigo-950/40 text-indigo-400 font-mono font-black text-2xl border-2 border-indigo-900/30 shadow-inner hover:border-indigo-400 transition-all duration-300 overflow-hidden relative">
                    {profile.photoDriveLink ? (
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
                        <span className="absolute inset-0 flex items-center justify-center -z-10 bg-indigo-955/40">
                          {getInitials(profile.fullName)}
                        </span>
                      </>
                    ) : (
                      getInitials(profile.fullName)
                    )}
                  </div>
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-emerald-500 rounded-full border-2 border-slate-900 flex items-center justify-center text-white" title="Active Account">
                    <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </div>
                </div>

                <div className="space-y-1">
                  <h2 className="text-lg font-black text-white uppercase tracking-tight">
                    {profile.fullName}
                  </h2>
                  <p className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                    {profile.user.role} // IT&apos;30 BATCH
                  </p>
                </div>
              </div>

              {/* Details table styled cleanly */}
              <div className="mt-8 border-t border-slate-800 pt-5 space-y-4 text-xs">
                
                <div className="flex justify-between items-start gap-4 text-left">
                  <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// G-Suite Email:</span>
                  <span className="font-semibold text-slate-200 break-all">{profile.user.gsuiteEmail || profile.user.email}</span>
                </div>

                <div className="flex justify-between items-start gap-4 text-left">
                  <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// Personal Email:</span>
                  <span className="font-semibold text-slate-200 break-all">{profile.personalEmail || '—'}</span>
                </div>

                <div className="flex justify-between items-start gap-4 text-left">
                  <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// Date of Birth:</span>
                  <span className="font-semibold text-slate-200">
                    {profile.dateOfBirth ? new Date(profile.dateOfBirth).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    }) : '—'}
                  </span>
                </div>

                <div className="flex justify-between items-start gap-4 text-left">
                  <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// Phone:</span>
                  <span className="font-semibold text-slate-200">{profile.phone}</span>
                </div>

                <div className="flex justify-between items-start gap-4 text-left">
                  <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// Geo Bounds:</span>
                  <span className="font-semibold text-slate-200">{profile.city}, {profile.state}</span>
                </div>

                <div className="flex justify-between items-start gap-4 text-left">
                  <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// Hostel Room:</span>
                  <span className="font-semibold text-slate-200">
                    {profile.hostel === 'Day Scholar' ? (
                      <span className="text-slate-500 italic">Day Scholar</span>
                    ) : (
                      `${profile.hostel} ${profile.room ? `// Room ${profile.room}` : ''}`
                    )}
                  </span>
                </div>

                {profile.interests && (
                  <div className="flex flex-col gap-1 border-t border-slate-800 pt-3 text-left">
                    <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// Technology Focus:</span>
                    <span className="font-bold text-indigo-400">{profile.interests}</span>
                  </div>
                )}

                {profile.bio && (
                  <div className="flex flex-col gap-1 border-t border-slate-800 pt-3 text-left">
                    <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// Biography:</span>
                    <p className="text-slate-450 leading-relaxed italic">&ldquo;{profile.bio}&rdquo;</p>
                  </div>
                )}

                {profile.hobbies && (
                  <div className="flex flex-col gap-1 border-t border-slate-800 pt-3 text-left">
                    <span className="font-mono font-bold text-slate-500 text-[9px] uppercase tracking-wider">// Hobbies:</span>
                    <span className="text-slate-300 font-semibold">{profile.hobbies}</span>
                  </div>
                )}
              </div>

              {/* Social Connections */}
              {(profile.github || profile.linkedin) && (
                <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-center gap-4">
                  {profile.github && (
                    <a
                      href={profile.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-slate-400 hover:text-white transition-colors uppercase tracking-wider"
                    >
                      <svg className="w-4.5 h-4.5" fill="currentColor" viewBox="0 0 24 24">
                        <path fillRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.867 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.479C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z" clipRule="evenodd" />
                      </svg>
                      GitHub
                    </a>
                  )}
                  {profile.linkedin && (
                    <a
                      href={profile.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-slate-400 hover:text-indigo-400 transition-colors uppercase tracking-wider"
                    >
                      <svg className="w-4.5 h-4.5" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                      </svg>
                      LinkedIn
                    </a>
                  )}
                </div>
              )}

              {/* Action Button: Edit Toggle */}
              <button
                onClick={() => {
                  setIsEditing(!isEditing);
                  setEditSuccess(null);
                  setEditError(null);
                }}
                className="w-full mt-6 py-2.5 px-4 border border-slate-800 hover:bg-slate-955 bg-slate-950 text-slate-350 font-bold rounded-xl text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                {isEditing ? 'Cancel Edit Mode' : 'Modify Profile Details'}
              </button>
            </div>
          </div>

          {/* RIGHT PANEL: FORMS AND MANAGEMENT CONTROLS */}
          <div className="lg:col-span-7 space-y-8">
            
            {/* SUB-PANEL A: EDIT FORM */}
            {isEditing && (
              <div className="bg-slate-900 border border-slate-800 shadow-lg rounded-3xl p-6 sm:p-8 space-y-6 relative overflow-hidden tech-clip animate-slide-in-right">
                
                <div className="flex justify-between items-center border-b border-slate-800 pb-3 text-left">
                  <div>
                    <span className="text-[8px] font-mono font-black text-indigo-400 uppercase tracking-widest">
                      MUTATION_LOCK_ENABLED
                    </span>
                    <h3 className="text-sm font-black text-white uppercase tracking-tight mt-0.5">
                      Edit Identity Parameters
                    </h3>
                  </div>
                </div>

                {editError && (
                  <div className="p-3 bg-rose-955 bg-rose-905 bg-rose-950/20 border border-rose-900/35 rounded-xl text-xs font-bold text-rose-400 text-left uppercase tracking-wide">
                    ⚠️ MUTATION_ERROR: {editError}
                  </div>
                )}

                <form onSubmit={handleUpdateProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1 text-left">
                      <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Full Name</label>
                      <input
                        type="text"
                        required
                        disabled={editLoading}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="space-y-1 text-left">
                      <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Date of Birth</label>
                      <input
                        type="date"
                        required
                        disabled={editLoading}
                        value={dateOfBirth}
                        max={new Date().toISOString().split('T')[0]}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="space-y-1 text-left">
                      <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Phone Number</label>
                      <input
                        type="text"
                        required
                        disabled={editLoading}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="space-y-1 text-left">
                      <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">City</label>
                      <input
                        type="text"
                        required
                        disabled={editLoading}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="space-y-1 text-left sm:col-span-2">
                      <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">State</label>
                      <input
                        type="text"
                        required
                        disabled={editLoading}
                        value={state}
                        onChange={(e) => setState(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-2 text-left">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Hostel</label>
                        <select
                          required
                          disabled={editLoading}
                          value={hostel}
                          onChange={(e) => setHostel(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-555/20 focus:border-indigo-500 transition-colors cursor-pointer"
                        >
                          <option value="H-7" className="bg-slate-900">H-7</option>
                          <option value="H-8" className="bg-slate-900">H-8</option>
                          <option value="H-9" className="bg-slate-900">H-9</option>
                          <option value="H-10" className="bg-slate-900">H-10</option>
                          <option value="H-11" className="bg-slate-900">H-11</option>
                          <option value="Nivedita Hall of Residence" className="bg-slate-900">Nivedita Hall of Residence</option>
                          <option value="Day Scholar" className="bg-slate-900">Day Scholar</option>
                        </select>
                      </div>

                      {hostel !== '' && hostel !== 'Day Scholar' && (
                        <div className="space-y-1 animate-fade-in">
                          <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Room Number</label>
                          <input
                            type="text"
                            required
                            disabled={editLoading}
                            value={room}
                            onChange={(e) => setRoom(e.target.value)}
                            className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 pt-2">
                    <div className="space-y-1 text-left">
                      <label className="block text-[9px] font-mono font-bold text-slate-450 uppercase tracking-widest">Technology Focus</label>
                      <input
                        type="text"
                        disabled={editLoading}
                        value={interests}
                        onChange={(e) => setInterests(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="space-y-1 text-left">
                      <label className="block text-[9px] font-mono font-bold text-slate-455 dark:text-slate-450 uppercase tracking-widest">Bio</label>
                      <textarea
                        disabled={editLoading}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        rows={2}
                        className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none"
                      />
                    </div>

                    <div className="space-y-1 text-left">
                      <label className="block text-[9px] font-mono font-bold text-slate-455 dark:text-slate-450 uppercase tracking-widest">Hobbies</label>
                      <input
                        type="text"
                        required
                        disabled={editLoading}
                        value={hobbies}
                        onChange={(e) => setHobbies(e.target.value)}
                        className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1 text-left">
                          <label className="block text-[9px] font-mono font-bold text-slate-450 uppercase tracking-widest">GitHub Profile URL</label>
                          <input
                            type="text"
                            disabled={editLoading}
                            value={github}
                            onChange={(e) => setGithub(e.target.value)}
                            className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          />
                        </div>
                        <div className="space-y-1 text-left">
                          <label className="block text-[9px] font-mono font-bold text-slate-455 dark:text-slate-450 uppercase tracking-widest">LinkedIn Profile URL</label>
                          <input
                            type="text"
                            disabled={editLoading}
                            value={linkedin}
                            onChange={(e) => setLinkedin(e.target.value)}
                            className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          />
                        </div>
                        <div className="space-y-1 text-left sm:col-span-2">
                          <label className="block text-[9px] font-mono font-bold text-slate-455 dark:text-slate-450 uppercase tracking-widest">Personal Email Address</label>
                          <input
                            type="email"
                            required
                            disabled={editLoading}
                            value={personalEmail}
                            onChange={(e) => setPersonalEmail(e.target.value)}
                            className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          />
                        </div>
                        <div className="space-y-1 text-left sm:col-span-2">
                          <label className="block text-[9px] font-mono font-bold text-slate-455 dark:text-slate-450 uppercase tracking-widest">G-Drive Link of Your Photo</label>
                          <input
                            type="text"
                            required
                            disabled={editLoading}
                            value={photoDriveLink}
                            onChange={(e) => setPhotoDriveLink(e.target.value)}
                            className="w-full px-4 py-2 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          />
                          <p className="text-[10px] text-slate-500 font-medium leading-relaxed mt-1 font-sans">
                            Upload your photo to Google Drive, set sharing to &apos;Anyone with the link&apos; → Viewer, then paste the file link here.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={editLoading}
                    className="w-full py-3 px-4 bg-indigo-650 hover:bg-indigo-600 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all active:scale-95 cursor-pointer border border-indigo-700/25 mt-4"
                  >
                    {editLoading ? 'Saving parameters...' : 'Write Changes'}
                  </button>
                </form>
              </div>
            )}

            {/* Notification messages (edit success) */}
            {editSuccess && (
              <div className="p-3.5 bg-emerald-950/20 border border-emerald-900/30 rounded-xl text-xs font-bold text-emerald-450 uppercase tracking-wide text-left">
                ✔ MUTATION_SUCCESS: {editSuccess}
              </div>
            )}

            {/* SUB-PANEL B: CHANGE PASSWORD SECURE */}
            <div className="bg-slate-900 border border-slate-800 shadow-xl rounded-3xl p-6 sm:p-8 space-y-6 relative overflow-hidden tech-clip">
              
              <div className="flex justify-between items-center border-b border-slate-800 pb-3 text-left">
                <div>
                  <span className="text-[8px] font-mono font-black text-rose-500 uppercase tracking-widest">
                    SECURITY_AUTHENTICATION_OVERRIDE
                  </span>
                  <h3 className="text-sm font-black text-white uppercase tracking-tight mt-0.5">
                    Modify Account Password
                  </h3>
                </div>
              </div>

              {passwordSuccess && (
                <div className="p-3.5 bg-emerald-950/20 border border-emerald-900/35 rounded-xl text-xs font-bold text-emerald-400 uppercase tracking-wide text-left">
                  ✔ SUCCESS: {passwordSuccess}
                </div>
              )}

              {passwordError && (
                <div className="p-3 bg-rose-955 bg-rose-950/20 border border-rose-900/35 rounded-xl text-xs font-bold text-rose-400 uppercase tracking-wide text-left">
                  ⚠️ SECURITY_ERROR: {passwordError}
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div className="space-y-1 text-left">
                  <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Current Password</label>
                  <input
                    type="password"
                    required
                    disabled={passwordLoading}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1 text-left">
                    <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">New Password</label>
                    <input
                      type="password"
                      required
                      disabled={passwordLoading}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>

                  <div className="space-y-1 text-left">
                    <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Confirm New Password</label>
                    <input
                      type="password"
                      required
                      disabled={passwordLoading}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="w-full py-3.5 px-4 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all active:scale-95 cursor-pointer mt-4"
                >
                  {passwordLoading ? 'Cryptographic update in progress...' : 'Commit New Password'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
