import React, { useState } from 'react';
import { ApiError, apiFetch } from '../api';
import type { User } from '../types';
import { formatDateIN, validateIndianMobile } from '../utils/formatters';

export function ProfilePage({
  user,
  onUserUpdated,
}: {
  user: User;
  onUserUpdated: (user: User) => void;
}) {
  const [fullName, setFullName] = useState(user.full_name);
  const [phone, setPhone] = useState(user.phone || '');
  const [address, setAddress] = useState(user.address || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');

    let formattedPhone = '';
    if (phone.trim()) {
      const phoneCheck = validateIndianMobile(phone);
      if (!phoneCheck.valid) {
        setProfileErr(phoneCheck.error || 'Enter a valid +91 mobile number.');
        return;
      }
      formattedPhone = phoneCheck.formatted;
    }

    setProfileSaving(true);
    try {
      const res = await apiFetch<{ user: User }>('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ full_name: fullName, phone: formattedPhone, address }),
      });
      setPhone(res.user.phone || '');
      onUserUpdated(res.user);
      setProfileMsg('Profile details saved successfully.');
    } catch (err) {
      setProfileErr(err instanceof ApiError ? err.message : 'Unable to save profile.');
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdMsg('');
    setPwdErr('');
    if (newPassword !== confirmPassword) {
      setPwdErr('New passwords do not match.');
      return;
    }
    setPwdSaving(true);
    try {
      await apiFetch('/auth/password', {
        method: 'PUT',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg('Password updated successfully.');
    } catch (err) {
      setPwdErr(err instanceof ApiError ? err.message : 'Unable to change password.');
    } finally {
      setPwdSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Account Profile
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {user.role === 'admin' ? 'Administrator Account' : 'Blood Seeker Account'} · Member since{' '}
          <span className="font-mono tabular-nums">{formatDateIN(user.created_at)}</span>
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Personal &amp; Contact Information
          </h2>
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            {profileMsg && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-800">
                {profileMsg}
              </div>
            )}
            {profileErr && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm text-red-800">
                {profileErr}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700">Email Address</label>
              <input
                type="email"
                disabled
                value={user.email}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Indian Mobile Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 90000 00100"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Address / Hospital Unit</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={profileSaving}
              className="rounded-lg bg-rose-800 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-900 disabled:opacity-50"
            >
              {profileSaving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Update Password
            </h2>
            <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
              {pwdMsg && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-800">
                  {pwdMsg}
                </div>
              )}
              {pwdErr && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm text-red-800">
                  {pwdErr}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">New Password (min. 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={pwdSaving}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-rose-50 disabled:opacity-50"
              >
                {pwdSaving ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Regional &amp; Center Settings
            </h2>
            <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Blood Center</dt>
                <dd className="mt-0.5 font-medium text-slate-900">Bengaluru Regional Blood Bank</dd>
              </div>
              <div>
                <dt className="text-slate-500">Language &amp; Country</dt>
                <dd className="mt-0.5 font-medium text-slate-900">English (India) · IN</dd>
              </div>
              <div>
                <dt className="text-slate-500">Time Zone &amp; Standard</dt>
                <dd className="mt-0.5 font-mono text-slate-800">Asia/Kolkata · IST (UTC+05:30)</dd>
              </div>
              <div>
                <dt className="text-slate-500">Date &amp; Currency Format</dt>
                <dd className="mt-0.5 font-mono text-slate-800">DD-MM-YYYY · INR (₹)</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
