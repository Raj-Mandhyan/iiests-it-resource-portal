'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../lib/api';

export default function Register() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form Fields State
  const [fullName, setFullName] = useState('');
  const [gsuiteEmail, setGsuiteEmail] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [photoDriveLink, setPhotoDriveLink] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');

  const [hostel, setHostel] = useState('');
  const [room, setRoom] = useState('');

  const [hobbies, setHobbies] = useState('');
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState('');
  
  const [github, setGithub] = useState('');
  const [linkedin, setLinkedin] = useState('');

  const validateForm = (): boolean => {
    if (fullName.trim().length < 2) {
      setError('Full Name must be at least 2 characters.');
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(gsuiteEmail)) {
      setError('Please provide a valid G-Suite email address.');
      return false;
    }

    if (!emailRegex.test(personalEmail)) {
      setError('Please provide a valid personal email address.');
      return false;
    }

    if (photoDriveLink.trim() === '') {
      setError('Google Drive photo link is required.');
      return false;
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
      setError('Please provide a valid Google Drive URL for your photo.');
      return false;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return false;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return false;
    }

    if (!dateOfBirth) {
      setError('Date of Birth is required.');
      return false;
    }

    const dobDate = new Date(dateOfBirth);
    if (isNaN(dobDate.getTime())) {
      setError('Invalid Date of Birth format.');
      return false;
    }

    if (dobDate > new Date()) {
      setError('Date of Birth cannot be in the future.');
      return false;
    }

    const birthYear = dobDate.getFullYear();
    if (birthYear < 1900 || birthYear > new Date().getFullYear() - 10) {
      setError('Please provide a realistic Date of Birth.');
      return false;
    }

    const phoneRegex = /^\+?[0-9\s\-()]{10,20}$/;
    if (!phoneRegex.test(phone.trim())) {
      setError('Please provide a valid phone number (10-20 digits).');
      return false;
    }

    if (city.trim() === '') {
      setError('City of residence is required.');
      return false;
    }

    if (state.trim() === '') {
      setError('State of residence is required.');
      return false;
    }

    if (hostel === '') {
      setError('Please select a Hostel or select Day Scholar.');
      return false;
    }

    if (hostel !== 'Day Scholar') {
      if (room.trim() === '') {
        setError('Room Number is required for hostel residents.');
        return false;
      }
    }

    if (hobbies.trim() === '') {
      setError('Please share at least one hobby.');
      return false;
    }

    const validateUrl = (urlStr: string, fieldName: string): boolean => {
      if (urlStr.trim() !== '') {
        try {
          new URL(urlStr.trim());
        } catch {
          setError(`Invalid URL format for ${fieldName}. Make sure it starts with http:// or https://`);
          return false;
        }
      }
      return true;
    };

    if (!validateUrl(github, 'GitHub URL')) return false;
    if (!validateUrl(linkedin, 'LinkedIn URL')) return false;

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validateForm()) return;

    setLoading(true);
    const payload = {
      fullName: fullName.trim(),
      gsuiteEmail: gsuiteEmail.toLowerCase().trim(),
      personalEmail: personalEmail.toLowerCase().trim(),
      photoDriveLink: photoDriveLink.trim(),
      phone: phone.trim(),
      city: city.trim(),
      state: state.trim(),
      hostel: hostel.trim(),
      room: hostel === 'Day Scholar' ? null : room.trim(),
      hobbies: hobbies.trim(),
      password,
      confirmPassword,
      dateOfBirth,
      bio: bio.trim() !== '' ? bio.trim() : null,
      interests: interests.trim() !== '' ? interests.trim() : null,
      github: github.trim() !== '' ? github.trim() : null,
      linkedin: linkedin.trim() !== '' ? linkedin.trim() : null,
    };

    try {
      const res = await api.register(payload);
      if (res.success) {
        window.location.href = '/';
      } else {
        setError(res.message || 'Registration failed. Please check your credentials.');
        setLoading(false);
      }
    } catch {
      setError('Unable to reach authentication server. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 bg-slate-955 bg-slate-950 transition-colors duration-300 relative overflow-hidden bg-tech-dots min-h-[calc(100vh-4rem)]">
      {/* Subtle colorful glow layers */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-xl h-96 opacity-10 pointer-events-none z-0">
        <div className="absolute inset-0 rounded-full bg-indigo-500 blur-[100px]" />
      </div>

      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 shadow-xl rounded-3xl p-6 sm:p-8 space-y-8 relative z-10 tech-clip">
        
        {/* Welcome Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-950/40 text-indigo-400 text-[9px] font-mono font-bold rounded-md uppercase tracking-widest border border-indigo-900/30">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
            WELCOME_TO_THE_IT_COMMUNITY
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase mt-4">
            IT&apos;30 Juniors Registration
          </h1>
          <p className="text-xs text-slate-400 font-medium max-w-md mx-auto leading-relaxed">
            Create your account to unlock curated syllabus maps, previous year exam keys, and personalized student references.
          </p>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="p-3.5 bg-rose-950/20 border border-rose-900/30 rounded-xl text-xs font-bold text-rose-400 text-center animate-shake uppercase tracking-wide">
            ⚠️ ONBOARDING_ERROR: {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
                 {/* SECTION 1: ACCOUNT INFORMATION */}
          <div className="space-y-4">
            <h3 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-800 pb-1.5">
              [01] Account Credentials
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1 text-left sm:col-span-2">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Full Name</label>
                <input
                  type="text"
                  required
                  disabled={loading}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Raj Mandhyan"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">G-Suite Email Address</label>
                <input
                  type="email"
                  required
                  disabled={loading}
                  value={gsuiteEmail}
                  onChange={(e) => setGsuiteEmail(e.target.value)}
                  placeholder="your.name@iiests.ac.in"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Personal Email Address</label>
                <input
                  type="email"
                  required
                  disabled={loading}
                  value={personalEmail}
                  onChange={(e) => setPersonalEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1 text-left sm:col-span-2">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Date of Birth</label>
                <input
                  type="date"
                  required
                  disabled={loading}
                  value={dateOfBirth}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors cursor-pointer"
                />
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Password</label>
                <input
                  type="password"
                  required
                  disabled={loading}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Confirm Password</label>
                <input
                  type="password"
                  required
                  disabled={loading}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: CONTACT */}
          <div className="space-y-4">
            <h3 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-800 pb-1.5">
              [02] Contact Geographics
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Phone Number</label>
                <input
                  type="text"
                  required
                  disabled={loading}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">City</label>
                <input
                  type="text"
                  required
                  disabled={loading}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Mumbai"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">State</label>
                <input
                  type="text"
                  required
                  disabled={loading}
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="e.g. Maharashtra"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: HOSTEL */}
          <div className="space-y-4">
            <h3 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-800 pb-1.5">
              [03] Hostel Information
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Hostel</label>
                <select
                  required
                  disabled={loading}
                  value={hostel}
                  onChange={(e) => setHostel(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors cursor-pointer"
                >
                  <option value="" className="bg-slate-900 text-slate-500">Select Hostel</option>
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
                <div className="space-y-1 text-left animate-fade-in">
                  <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Room Number</label>
                  <input
                    type="text"
                    required
                    disabled={loading}
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="e.g. 402"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                  />
                </div>
              )}
            </div>
          </div>

          {/* SECTION 4: ABOUT YOU */}
          <div className="space-y-4">
            <h3 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-800 pb-1.5">
              [04] Interests & Bio
            </h3>
            
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1 text-left">
                  <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Hobbies</label>
                  <input
                    type="text"
                    required
                    disabled={loading}
                    value={hobbies}
                    onChange={(e) => setHobbies(e.target.value)}
                    placeholder="e.g. Coding, Basketball, Chess"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="space-y-1 text-left">
                  <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Technology Interests</label>
                  <input
                    type="text"
                    disabled={loading}
                    value={interests}
                    onChange={(e) => setInterests(e.target.value)}
                    placeholder="e.g. Web Dev, AI, Security"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Short Bio</label>
                <textarea
                  disabled={loading}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell us a little bit about yourself..."
                  rows={2}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors resize-none"
                />
              </div>
            </div>
          </div>

          {/* SECTION 5: SOCIALS */}
          <div className="space-y-4">
            <h3 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-800 pb-1.5">
              [05] Social Handles
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">GitHub Profile URL (Optional)</label>
                <input
                  type="text"
                  disabled={loading}
                  value={github}
                  onChange={(e) => setGithub(e.target.value)}
                  placeholder="https://github.com/username"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">LinkedIn Profile URL (Optional)</label>
                <input
                  type="text"
                  disabled={loading}
                  value={linkedin}
                  onChange={(e) => setLinkedin(e.target.value)}
                  placeholder="https://linkedin.com/in/username"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-955 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
                />
              </div>
            </div>
          </div>

          {/* SECTION 6: PROFILE PHOTO */}
          <div className="space-y-4">
            <h3 className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-800 pb-1.5">
              [06] Profile Photo
            </h3>
            
            <div className="space-y-1 text-left">
              <label className="block text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">G-Drive Link of Your Photo</label>
              <input
                type="text"
                required
                disabled={loading}
                value={photoDriveLink}
                onChange={(e) => setPhotoDriveLink(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-white text-xs font-semibold placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-550/20 focus:border-indigo-500 transition-colors"
              />
              <p className="text-[10px] text-slate-500 font-medium leading-relaxed mt-1 font-sans">
                Upload your photo to Google Drive, set sharing to &apos;Anyone with the link&apos; → Viewer, then paste the file link here.
              </p>
            </div>
          </div>

          {/* Create Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center py-3.5 px-4 bg-indigo-600 hover:bg-indigo-550 text-white font-bold rounded-xl shadow-md transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:scale-100 cursor-pointer text-xs uppercase tracking-wider border border-indigo-500/30 mt-6"
          >
            {loading ? (
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Creating profile record...</span>
              </div>
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        <div className="text-center pt-2 border-t border-slate-800">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
            Already registered?{' '}
            <Link
              href="/login"
              className="text-indigo-400 hover:underline font-bold"
            >
              Sign In Terminal
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
