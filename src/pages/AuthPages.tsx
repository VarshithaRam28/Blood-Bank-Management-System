import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, ShieldAlert } from 'lucide-react';
import { ApiError, apiFetch, setAuthToken } from '../api';
import type { User } from '../types';
import { validateIndianMobile } from '../utils/formatters';

export function LoginPage({
  onAuthSuccess,
  onNavigate,
}: {
  onAuthSuccess: (user: User) => void;
  onNavigate: (path: string) => void;
}) {
  const [mode, setMode] = useState<'login' | 'claim_admin' | 'passcode'>('login');
  const [adminStatus, setAdminStatus] = useState<{ adminExists: boolean; adminPasscodeConfigured: boolean } | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [passcode, setPasscode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ adminExists: boolean; adminPasscodeConfigured: boolean }>('/auth/status')
      .then((res) => {
        setAdminStatus(res);
        if (!res.adminExists && !res.adminPasscodeConfigured) {
          setMode('claim_admin');
        }
      })
      .catch(() => {});
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  async function handleClaimAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    let formattedPhone = '';
    if (adminPhone.trim()) {
      const check = validateIndianMobile(adminPhone);
      if (!check.valid) {
        setError(check.error || 'Invalid Indian mobile number.');
        return;
      }
      formattedPhone = check.formatted;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify({
          full_name: adminName,
          email: adminEmail,
          password: adminPassword,
          phone: formattedPhone,
        }),
      });
      setAuthToken(res.token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create administrator account.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePasscodeLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/admin-passcode', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setAuthToken(res.token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid administrator passcode.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-rose-50/30 px-4 py-10">
      <div className="mx-auto max-w-md">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-rose-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </button>

        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="border-b border-slate-100 pb-5">
            <p className="font-display text-sm font-semibold text-rose-800">Bengaluru Regional Blood Bank</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              {mode === 'claim_admin'
                ? 'Initial Administrator Setup'
                : mode === 'passcode'
                ? 'Administrator Passcode Sign In'
                : 'Sign in to Blood Bank Portal'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'claim_admin'
                ? 'No administrator account exists yet. Claim the primary admin account to manage Bengaluru donors, inventory, and requests.'
                : 'Access your Admin console or Blood Seeker dashboard (IST · Asia/Kolkata).'}
            </p>
          </div>

          <div className="mt-5 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('login');
              }}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Email Sign In
            </button>
            {adminStatus && !adminStatus.adminExists && !adminStatus.adminPasscodeConfigured && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('claim_admin');
                }}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'claim_admin' ? 'bg-white text-rose-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Setup Admin
              </button>
            )}
            {adminStatus?.adminPasscodeConfigured && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('passcode');
                }}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'passcode' ? 'bg-white text-rose-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin Passcode
              </button>
            )}
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@hospital.in"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-900 disabled:opacity-50"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'claim_admin' && (
            <form onSubmit={handleClaimAdmin} className="mt-5 space-y-4">
              <div>
                <label htmlFor="claim-name" className="block text-sm font-medium text-slate-700">
                  Administrator Full Name
                </label>
                <input
                  id="claim-name"
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Dr. Ananya Rao"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="claim-email" className="block text-sm font-medium text-slate-700">
                  Administrator Email
                </label>
                <input
                  id="claim-email"
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@bengalurubloodbank.in"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="claim-phone" className="block text-sm font-medium text-slate-700">
                  Indian Mobile Number (Optional)
                </label>
                <input
                  id="claim-phone"
                  type="tel"
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(e.target.value)}
                  placeholder="+91 90000 00100"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="claim-password" className="block text-sm font-medium text-slate-700">
                  Create Password (min. 8 characters)
                </label>
                <input
                  id="claim-password"
                  type="password"
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-900 disabled:opacity-50"
              >
                {loading ? 'Configuring Admin...' : 'Claim Administrator Account'}
              </button>
            </form>
          )}

          {mode === 'passcode' && (
            <form onSubmit={handlePasscodeLogin} className="mt-5 space-y-4">
              <div>
                <label htmlFor="admin-passcode" className="block text-sm font-medium text-slate-700">
                  Server Administrator Passcode
                </label>
                <div className="relative mt-1.5">
                  <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                  <input
                    id="admin-passcode"
                    type="password"
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter configured ADMIN_PASSCODE"
                    className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-900 disabled:opacity-50"
              >
                {loading ? 'Verifying...' : 'Sign In as Administrator'}
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
            Need a Blood Seeker account?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="font-semibold text-rose-800 hover:underline"
            >
              Register here
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage({
  onAuthSuccess,
  onNavigate,
}: {
  onAuthSuccess: (user: User) => void;
  onNavigate: (path: string) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const phoneCheck = validateIndianMobile(phone);
    if (!phoneCheck.valid) {
      setError(phoneCheck.error || 'Invalid Indian mobile number.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          email,
          phone: phoneCheck.formatted,
          address,
          password,
        }),
      });
      setAuthToken(res.token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-rose-50/30 px-4 py-10">
      <div className="mx-auto max-w-lg">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-rose-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </button>

        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="border-b border-slate-100 pb-5">
            <p className="font-display text-sm font-semibold text-rose-800">Bengaluru Regional Blood Bank</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              Blood Seeker Registration
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Create an account to search inventory in Bengaluru, submit hospital blood requests, and track approval status.
            </p>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Arjun Narasimha"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="arjun@sample.in"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700">
                  Indian Mobile (+91)
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 90000 00190"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="reg-address" className="block text-sm font-medium text-slate-700">
                  Address (Bengaluru, Karnataka)
                </label>
                <input
                  id="reg-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="No. 18, 4th Block, Jayanagar, Bengaluru, Karnataka – 560011"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700">
                  Password (min. 8 chars)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-confirm" className="block text-sm font-medium text-slate-700">
                  Confirm Password
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-900 disabled:opacity-50"
            >
              {loading ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="font-semibold text-rose-800 hover:underline"
            >
              Sign in
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
