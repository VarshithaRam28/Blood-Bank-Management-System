import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Building2, CheckCircle2, Phone, Search, XCircle } from 'lucide-react';
import { apiFetch } from '../api';
import { BLOOD_GROUPS, type BloodBankInfo, type BloodGroup, type InventoryItem, type User } from '../types';
import { LoadingSkeleton, StockStatusLabel } from '../components/ui';

export function BloodGroupSearchPage({
  user,
  onNavigate,
  standalone = false,
}: {
  user: User | null;
  onNavigate: (path: string, prefillGroup?: BloodGroup) => void;
  standalone?: boolean;
}) {
  const [selectedGroup, setSelectedGroup] = useState<BloodGroup | 'ALL'>('ALL');
  const [allGroups, setAllGroups] = useState<InventoryItem[]>([]);
  const [bankInfo, setBankInfo] = useState<BloodBankInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch<{ all_groups: InventoryItem[]; blood_bank_info: BloodBankInfo }>('/public/inventory')
      .then((res) => {
        setAllGroups(res.all_groups);
        setBankInfo(res.blood_bank_info);
      })
      .catch(() => setError('Unable to load live blood inventory.'))
      .finally(() => setLoading(false));
  }, []);

  const selectedItem = selectedGroup === 'ALL' ? null : allGroups.find((g) => g.blood_group === selectedGroup) || null;
  const displayed = selectedGroup === 'ALL' ? allGroups : selectedItem ? [selectedItem] : [];

  return (
    <div className={standalone ? 'min-h-screen bg-white' : ''}>
      {standalone && (
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="font-display text-lg font-bold tracking-tight text-rose-900 whitespace-nowrap shrink-0"
            >
              Bengaluru Regional Blood Bank
            </button>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-rose-800 whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Home</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate(user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/login')}
                className="rounded-lg bg-rose-800 px-4 py-2 text-sm font-medium text-white hover:bg-rose-900 whitespace-nowrap"
              >
                {user ? 'Open Portal' : 'Sign In'}
              </button>
            </div>
          </div>
        </header>
      )}

      <div className={standalone ? 'mx-auto max-w-7xl px-6 py-10' : 'space-y-6'}>
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Blood Group Availability Search
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a blood group to verify real-time cold-storage stock at Bengaluru Regional Blood Bank (IST · Asia/Kolkata).
          </p>
        </div>

        {/* Blood Group Selector */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <label htmlFor="search-bg-select" className="block text-xs font-medium text-slate-500">
                Required Blood Group
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedGroup('ALL')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedGroup === 'ALL'
                      ? 'border-rose-800 bg-rose-800 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-rose-50'
                  }`}
                >
                  All Groups
                </button>
                {BLOOD_GROUPS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setSelectedGroup(bg)}
                    className={`rounded-lg border px-3 py-2 font-mono text-xs font-semibold transition-colors whitespace-nowrap ${
                      selectedGroup === bg
                        ? 'border-rose-800 bg-rose-800 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-rose-50'
                    }`}
                  >
                    {bg}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full md:w-56">
              <label htmlFor="search-bg-select" className="block text-xs font-medium text-slate-500">
                Quick Dropdown
              </label>
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <select
                  id="search-bg-select"
                  value={selectedGroup}
                  onChange={(e) => setSelectedGroup(e.target.value as BloodGroup | 'ALL')}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
                >
                  <option value="ALL">All Blood Groups</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {loading && <LoadingSkeleton rows={4} />}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Selected Single Group Banner */}
        {!loading && selectedItem && (
          <div
            className={`rounded-xl border p-6 ${
              selectedItem.units_available === 0
                ? 'border-red-200 bg-red-50/70'
                : selectedItem.units_available <= selectedItem.low_stock_threshold
                ? 'border-amber-200 bg-amber-50/60'
                : 'border-emerald-200 bg-emerald-50/50'
            }`}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                {selectedItem.units_available === 0 ? (
                  <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-700" aria-hidden="true" />
                ) : selectedItem.units_available <= selectedItem.low_stock_threshold ? (
                  <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
                )}
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {selectedItem.units_available === 0
                      ? `Stock Currently Unavailable for Blood Group ${selectedItem.blood_group}`
                      : `${selectedItem.units_available} Unit(s) Available for Blood Group ${selectedItem.blood_group}`}
                  </h2>
                  <p className="mt-1 text-sm text-slate-700">
                    {selectedItem.units_available === 0
                      ? `There are currently 0 units of ${selectedItem.blood_group} in cold storage. Contact our sample emergency desk (+91 90000 00108) for Bengaluru/Karnataka blood bank coordination.`
                      : selectedItem.units_available <= selectedItem.low_stock_threshold
                      ? `Inventory is below the safe reserve threshold (${selectedItem.low_stock_threshold} units). Submit a request promptly or coordinate with our Wilson Garden desk.`
                      : `Verified units are ready for hospital request allocation and clinician cross-matching.`}
                  </p>
                </div>
              </div>

              {selectedItem.units_available > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(user ? '/requests' : '/register', selectedItem.blood_group)
                  }
                  className="rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-900 whitespace-nowrap shrink-0"
                >
                  {user ? 'Request This Group' : 'Register to Request'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Inventory Results Grid */}
        {!loading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {displayed.map((item) => (
              <div key={item.blood_group} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-2xl font-bold text-rose-800">{item.blood_group}</span>
                  <StockStatusLabel units={item.units_available} threshold={item.low_stock_threshold} />
                </div>
                <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">Units in Stock</span>
                  <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {item.units_available}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Reserve threshold: {item.low_stock_threshold} units
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Blood Bank Facility Information */}
        {bankInfo && (
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <div className="flex items-center gap-2 text-rose-800">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {bankInfo.facility_name}
                  </h3>
                </div>
                <p className="mt-2 text-sm text-slate-600">{bankInfo.address}</p>
                <p className="mt-1.5 text-xs text-slate-600">
                  <strong>Donor Registration:</strong> {bankInfo.donor_hours || 'Monday–Saturday, 9:00 AM–5:00 PM IST'}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  <strong>Request Assistance:</strong> {bankInfo.request_hours || 'Monday–Sunday, 24 hours (administrative submission only)'}
                </p>
              </div>
              <div className="flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 md:border-t-0 md:border-l md:pl-6 md:pt-0">
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-rose-800" aria-hidden="true" />
                  <span className="text-sm font-medium text-slate-700">Emergency Contact Desk:</span>
                  <span className="font-mono text-sm font-semibold text-rose-800">{bankInfo.emergency_phone}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-500">{bankInfo.clinical_notice}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
