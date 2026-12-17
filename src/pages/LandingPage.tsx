import React, { useEffect, useState } from 'react';
import { ArrowRight, Download, Droplets, FolderArchive, Search, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api';
import type { BloodBankInfo, InventoryItem, User } from '../types';
import { StockStatusLabel } from '../components/ui';
import {
  downloadProjectSourceZip,
  formatBytes,
  type ProjectManifest,
} from '../utils/downloadSourceZip';

export function LandingPage({
  user,
  onNavigate,
}: {
  user: User | null;
  onNavigate: (path: string) => void;
}) {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [bankInfo, setBankInfo] = useState<BloodBankInfo | null>(null);
  const [manifest, setManifest] = useState<ProjectManifest | null>(null);
  const [manifestOpen, setManifestOpen] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState('');
  const [loading, setLoading] = useState(true);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [suiteImgFailed, setSuiteImgFailed] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch<{ all_groups: InventoryItem[]; blood_bank_info: BloodBankInfo }>('/public/inventory')
        .then((res) => {
          setInventory(res.all_groups);
          setBankInfo(res.blood_bank_info);
        })
        .catch(() => {}),
      apiFetch<ProjectManifest>('/project/manifest')
        .then(setManifest)
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  async function handleDownloadZip() {
    setZipError('');
    setDownloadingZip(true);
    try {
      await downloadProjectSourceZip();
    } catch (err) {
      setZipError(err instanceof Error ? err.message : 'Unable to download ZIP archive.');
    } finally {
      setDownloadingZip(false);
    }
  }

  const totalUnits = inventory.reduce((sum, item) => sum + item.units_available, 0);
  const availableGroups = inventory.filter((item) => item.units_available > 0).length;

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-left font-display text-lg font-bold tracking-tight text-rose-900 whitespace-nowrap shrink-0"
          >
            Bengaluru Regional Blood Bank
          </button>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#availability" className="transition-colors hover:text-rose-800 whitespace-nowrap shrink-0">
              Availability
            </a>
            <a href="#workflows" className="transition-colors hover:text-rose-800 whitespace-nowrap shrink-0">
              Workflows
            </a>
            <a href="#facility" className="transition-colors hover:text-rose-800 whitespace-nowrap shrink-0">
              Facility
            </a>
            <button
              type="button"
              onClick={() => onNavigate(user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/login')}
              className="transition-colors hover:text-rose-800 whitespace-nowrap shrink-0"
            >
              {user ? 'Open Portal' : 'Sign In'}
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/search')}
              className="rounded-lg bg-rose-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-900 whitespace-nowrap shrink-0"
            >
              Search Blood Stock
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split Section */}
        <section className="mx-auto max-w-7xl px-6 py-14 lg:py-20">
          <div className="grid items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-rose-800">
                Bengaluru, Karnataka, India · IST (UTC+05:30)
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-slate-900 [text-wrap:balance]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08 }}
              >
                Verified blood inventory and safe hospital fulfillment
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                Manage medically screened donors across Bengaluru, track real-time blood group units through audited donation and issue ledgers, and coordinate hospital blood requests with transaction-safe precision.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate(user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-rose-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-900 whitespace-nowrap"
                >
                  <span>{user ? 'Go to Dashboard' : 'Register as Blood Seeker'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-rose-50/60 hover:border-rose-200 whitespace-nowrap"
                >
                  Staff &amp; Seeker Sign In
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] overflow-hidden rounded-xl border border-slate-200 bg-rose-50/40">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_blood_bank_lab_1797436861182.jpg"
                    alt="Clinical blood bank laboratory with refrigerated blood storage and hematology workstation"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-rose-50 to-white p-8 text-center">
                    <Droplets className="h-10 w-10 text-rose-800" aria-hidden="true" />
                    <p className="mt-3 font-display text-lg font-semibold text-slate-900">
                      Bengaluru Regional Blood Bank Laboratory
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Cold-chain verified storage and cross-match testing
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-column live metric strip below hero split */}
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Verified Units</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {loading ? '—' : totalUnits}
              </p>
              <p className="mt-1 text-xs text-slate-500">Live cold-storage inventory</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Blood Groups In Stock</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {loading ? '—' : `${availableGroups} / 8`}
              </p>
              <p className="mt-1 text-xs text-slate-500">Updated on every transaction</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Donor Hours (IST)</p>
              <p className="mt-2 font-display text-lg font-semibold text-slate-900">
                9:00 AM–5:00 PM
              </p>
              <p className="mt-1 text-xs text-slate-500">Monday–Saturday · Asia/Kolkata</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Request Allocation</p>
              <p className="mt-2 font-display text-lg font-semibold text-slate-900">
                Exact Group Match
              </p>
              <p className="mt-1 text-xs text-slate-500">24-hour administrative request intake</p>
            </div>
          </div>
        </section>

        {/* Live Availability Grid */}
        <section id="availability" className="border-t border-slate-100 bg-rose-50/30 py-16">
          <div className="mx-auto max-w-7xl px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Current Blood Group Inventory
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Real-time unit counts across all eight blood groups in Bengaluru. Units are adjusted solely through validated donations, approved issues, and audited adjustments.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/search')}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-2 text-sm font-medium text-rose-900 transition-colors hover:bg-rose-50 whitespace-nowrap"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Filter &amp; Check Availability</span>
              </button>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {inventory.map((item) => (
                <div
                  key={item.blood_group}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-2xl font-bold text-rose-800">{item.blood_group}</span>
                    <StockStatusLabel units={item.units_available} threshold={item.low_stock_threshold} />
                  </div>
                  <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                    <span className="text-xs text-slate-500">Available Stock</span>
                    <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {item.units_available} units
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Core Capabilities Bento */}
        <section id="workflows" className="mx-auto max-w-7xl px-6 py-16">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Built for clinical traceability and operational clarity
            </h2>
            <p className="mt-2 text-base text-slate-600">
              Every step from donor registration in Bengaluru to hospital delivery across Karnataka is recorded in a normalized relational audit trail.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <p className="font-mono text-xs font-medium text-rose-800">01. Donor Screening</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                Registered vs. Screened Eligibility
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Registration alone never grants donation clearance. Staff record haemoglobin checks and clinical notes before moving a donor to Screened Eligible status.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <p className="font-mono text-xs font-medium text-rose-800">02. Ledger Integrity</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                Validated Inventory Transactions
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Stock balances change only through verified donor collections, approved hospital issues, reversals, or documented expiry removals.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <p className="font-mono text-xs font-medium text-rose-800">03. Request Safety</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                Transaction-Safe Approvals
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Approvals check exact blood group stock atomically and prevent over-allocation. Final cross-matching remains under qualified clinician oversight.
              </p>
            </div>
          </div>
        </section>

        {/* Facility Section */}
        <section id="facility" className="border-t border-slate-100 bg-slate-50/60 py-16">
          <div className="mx-auto grid max-w-7xl items-stretch gap-10 px-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-white">
                {!suiteImgFailed ? (
                  <img
                    src="/src/assets/images/donor_care_suite_1797436862018.jpg"
                    alt="Bright minimalist blood donation lounge with ergonomic donor chairs"
                    referrerPolicy="no-referrer"
                    onError={() => setSuiteImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[280px] items-center justify-center bg-rose-50 p-8 text-center">
                    <ShieldCheck className="h-10 w-10 text-rose-800" aria-hidden="true" />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col justify-center lg:col-span-6">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                {bankInfo?.facility_name || 'Bengaluru Regional Blood Bank'}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {bankInfo?.clinical_notice ||
                  'Inventory reflects verified whole-blood and red-cell units in cold storage at Bengaluru Regional Blood Bank (Asia/Kolkata, IST). Final patient cross-matching and compatibility verification are performed exclusively by licensed laboratory clinicians. Sample hospital references imply no official affiliation.'}
              </p>

              <dl className="mt-6 space-y-3 border-t border-slate-200 pt-5 text-sm">
                <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                  <dt className="font-medium text-slate-500">Center Address</dt>
                  <dd className="text-right text-slate-900">
                    {bankInfo?.address || 'No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India'}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                  <dt className="font-medium text-slate-500">Donor Registration Hours</dt>
                  <dd className="text-right text-slate-900">
                    {bankInfo?.donor_hours || 'Monday–Saturday, 9:00 AM–5:00 PM IST (UTC+05:30)'}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                  <dt className="font-medium text-slate-500">Blood Request Assistance</dt>
                  <dd className="text-right text-slate-900">
                    {bankInfo?.request_hours || 'Monday–Sunday, 24 hours (administrative request submission only)'}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                  <dt className="font-medium text-slate-500">Emergency Contact Desk</dt>
                  <dd className="text-right font-mono font-medium text-rose-800">
                    {bankInfo?.emergency_phone || '+91 90000 00108 (Sample Emergency Desk)'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
        {/* Project Source & DevOps Package */}
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <div>
            <p className="font-medium text-slate-700">
              Bengaluru Regional Blood Bank · No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India
            </p>
            <p className="mt-1">
              Time Zone: Asia/Kolkata (IST, UTC+05:30) · Sample Emergency Desk: +91 90000 00108 · Regional Standard: English (India) / INR (₹) / DD-MM-YYYY
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 shrink-0">
            <button type="button" onClick={() => onNavigate('/search')} className="hover:text-slate-900">
              Search Stock
            </button>
            <button type="button" onClick={() => onNavigate('/login')} className="hover:text-slate-900">
              Sign In
            </button>
            <button type="button" onClick={() => onNavigate('/register')} className="hover:text-slate-900">
              Register
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
