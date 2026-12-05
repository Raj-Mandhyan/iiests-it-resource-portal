'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { isSafeExternalUrl } from '../../lib/resourceMeta';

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

export default function Register() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Account
  const [fullName, setFullName] = useState('');
  const [gsuiteEmail, setGsuiteEmail] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [photoDriveLink, setPhotoDriveLink] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  // Contact & Hostel
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [hostel, setHostel] = useState('');
  const [room, setRoom] = useState('');

  // Bio & Socials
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

    try {
      const parsed = new URL(photoDriveLink.trim());
      const validDrive =
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'drive.google.com' || parsed.hostname === 'docs.google.com') &&
        (parsed.pathname.includes('/file/d/') ||
          parsed.pathname.includes('/open') ||
          parsed.pathname.includes('/d/'));
      if (!validDrive) {
        setError('Please provide a valid HTTPS Google Drive link for your photo.');
        return false;
      }
    } catch {
      setError('Please provide a valid HTTPS Google Drive link for your photo.');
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
    if (isNaN(dobDate.getTime()) || dobDate > new Date()) {
      setError('Please provide a valid Date of Birth.');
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
    if (city.trim() === '' || state.trim() === '') {
      setError('City and State of residence are required.');
      return false;
    }
    if (hostel === '') {
      setError('Please select a Hostel or Day Scholar.');
      return false;
    }
    if (hostel !== 'Day Scholar' && room.trim() === '') {
      setError('Room Number is required for hostel residents.');
      return false;
    }
    if (hobbies.trim() === '') {
      setError('Please share at least one hobby.');
      return false;
    }
    if (github.trim() !== '' && !isSafeExternalUrl(github)) {
      setError('GitHub URL must start with http:// or https://.');
      return false;
    }
    if (linkedin.trim() !== '' && !isSafeExternalUrl(linkedin)) {
      setError('LinkedIn URL must start with http:// or https://.');
      return false;
    }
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
      if (res.success && res.data) {
        setUser(res.data);
        router.push('/');
      } else {
        setError(res.message || 'Registration failed. Please check your entries.');
        setLoading(false);
      }
    } catch {
      setError('Unable to reach authentication server. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 max-w-2xl mx-auto w-full px-3.5 sm:px-6 py-6 md:py-12">
      <div className="rounded-2xl bg-[#0f1623] border border-slate-800/80 p-5 sm:p-8 space-y-6 shadow-xl shadow-black/25">
        <div className="space-y-1.5 text-center">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-500/12 border border-indigo-500/25 text-[11px] font-medium text-indigo-300">
            IT&apos;30 Onboarding
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-50 tracking-tight pt-1">
            Create Student Account
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
            Set up your batch profile to access personal settings and connect with the department.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-300 text-center"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 1. Account Credentials */}
          <fieldset className="space-y-3.5">
            <legend className="text-xs font-mono font-semibold text-indigo-400 uppercase tracking-wider pb-1.5 border-b border-slate-800 w-full">
              1. Account Credentials
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="reg-name" className="block text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  required
                  disabled={loading}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full name"
                  className={inputClass}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-gsuite" className="block text-xs font-medium text-slate-300">
                  G-Suite Email
                </label>
                <input
                  id="reg-gsuite"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  disabled={loading}
                  value={gsuiteEmail}
                  onChange={(e) => setGsuiteEmail(e.target.value)}
                  placeholder="your.name@iiests.ac.in"
                  className={inputClass}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-personal" className="block text-xs font-medium text-slate-300">
                  Personal Email
                </label>
                <input
                  id="reg-personal"
                  type="email"
                  inputMode="email"
                  required
                  disabled={loading}
                  value={personalEmail}
                  onChange={(e) => setPersonalEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="reg-dob" className="block text-xs font-medium text-slate-300">
                  Date of Birth
                </label>
                <input
                  id="reg-dob"
                  type="date"
                  required
                  disabled={loading}
                  value={dateOfBirth}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-pass" className="block text-xs font-medium text-slate-300">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="reg-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    disabled={loading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className={`${inputClass} pr-14`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-200 px-1.5 py-1 cursor-pointer"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-confirm" className="block text-xs font-medium text-slate-300">
                  Confirm Password
                </label>
                <input
                  id="reg-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  disabled={loading}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className={inputClass}
                />
              </div>
            </div>
          </fieldset>

          {/* 2. Contact & Hostel */}
          <fieldset className="space-y-3.5">
            <legend className="text-xs font-mono font-semibold text-indigo-400 uppercase tracking-wider pb-1.5 border-b border-slate-800 w-full">
              2. Contact &amp; Hostel
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="reg-phone" className="block text-xs font-medium text-slate-300">
                  Phone Number
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  disabled={loading}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="reg-city" className="block text-xs font-medium text-slate-300">
                  City
                </label>
                <input
                  id="reg-city"
                  type="text"
                  required
                  disabled={loading}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Kolkata"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="reg-state" className="block text-xs font-medium text-slate-300">
                  State
                </label>
                <input
                  id="reg-state"
                  type="text"
                  required
                  disabled={loading}
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="West Bengal"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="reg-hostel" className="block text-xs font-medium text-slate-300">
                  Hostel / Residence
                </label>
                <select
                  id="reg-hostel"
                  required
                  disabled={loading}
                  value={hostel}
                  onChange={(e) => setHostel(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select Hostel</option>
                  {HOSTELS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              {hostel !== '' && hostel !== 'Day Scholar' && (
                <div className="space-y-1">
                  <label htmlFor="reg-room" className="block text-xs font-medium text-slate-300">
                    Room Number
                  </label>
                  <input
                    id="reg-room"
                    type="text"
                    required
                    disabled={loading}
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="e.g. 402"
                    className={inputClass}
                  />
                </div>
              )}
            </div>
          </fieldset>

          {/* 3. Interests, Socials & Photo */}
          <fieldset className="space-y-3.5">
            <legend className="text-xs font-mono font-semibold text-indigo-400 uppercase tracking-wider pb-1.5 border-b border-slate-800 w-full">
              3. Profile &amp; Photo
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="reg-hobbies" className="block text-xs font-medium text-slate-300">
                  Hobbies
                </label>
                <input
                  id="reg-hobbies"
                  type="text"
                  required
                  disabled={loading}
                  value={hobbies}
                  onChange={(e) => setHobbies(e.target.value)}
                  placeholder="Coding, Chess, Music"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="reg-interests" className="block text-xs font-medium text-slate-300">
                  Tech Interests (Optional)
                </label>
                <input
                  id="reg-interests"
                  type="text"
                  disabled={loading}
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  placeholder="Web Dev, AI, Systems"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="reg-bio" className="block text-xs font-medium text-slate-300">
                Short Bio (Optional)
              </label>
              <textarea
                id="reg-bio"
                rows={2}
                disabled={loading}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell us a little about yourself..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="reg-github" className="block text-xs font-medium text-slate-300">
                  GitHub URL (Optional)
                </label>
                <input
                  id="reg-github"
                  type="url"
                  disabled={loading}
                  value={github}
                  onChange={(e) => setGithub(e.target.value)}
                  placeholder="https://github.com/username"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="reg-linkedin" className="block text-xs font-medium text-slate-300">
                  LinkedIn URL (Optional)
                </label>
                <input
                  id="reg-linkedin"
                  type="url"
                  disabled={loading}
                  value={linkedin}
                  onChange={(e) => setLinkedin(e.target.value)}
                  placeholder="https://linkedin.com/in/username"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="reg-photo" className="block text-xs font-medium text-slate-300">
                Profile Photo (Google Drive Link)
              </label>
              <input
                id="reg-photo"
                type="url"
                required
                disabled={loading}
                value={photoDriveLink}
                onChange={(e) => setPhotoDriveLink(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className={inputClass}
              />
              <p className="text-[11px] text-slate-400">
                Set sharing to &ldquo;Anyone with the link → Viewer&rdquo; on Google Drive, then paste the URL.
              </p>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Creating account...</span>
              </>
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400 pt-4 border-t border-slate-800/80">
          Already registered?{' '}
          <Link href="/login" className="text-indigo-400 hover:text-indigo-300 font-semibold">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
