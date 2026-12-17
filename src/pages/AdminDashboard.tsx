import React, { useEffect, useState } from 'react';
import { ArrowRight, ClipboardList, Download, Droplets, FileBarChart2, UserPlus } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import type { AdminDashboardData } from '../types';
import { formatDateIN } from '../utils/formatters';
import { downloadProjectSourceZip } from '../utils/downloadSourceZip';
import {
  BarChart,
  EmptyState,
  LoadingSkeleton,
  RequestStatusLabel,
  ScreeningStatusLabel,
} from '../components/ui';

export function AdminDashboardPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingZip, setDownloadingZip] = useState(false);

  async function handleDownloadZip() {
    setDownloadingZip(true);
    try {
      await downloadProjectSourceZip();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download source ZIP.');
    } finally {
      setDownloadingZip(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    apiFetch<AdminDashboardData>('/dashboard/admin')
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load dashboard data.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const { summary, inventory, recentRequests, recentDonors } = data;

  const kpis = [
    {
      label: 'Total Registered Donors',
      value: summary.totalDonors,
      detail: `${summary.eligibleDonors} screened eligible · ${summary.pendingScreeningDonors} pending screening`,
    },
    {
      label: 'Total Available Blood Units',
      value: summary.totalAvailableUnits,
      detail: `${inventory.filter((i) => i.units_available <= i.low_stock_threshold).length} blood group(s) low or empty`,
    },
    {
      label: 'Total Blood Requests',
      value: summary.totalRequests,
      detail: `${summary.rejectedRequests} rejected in history`,
    },
    {
      label: 'Pending Requests',
      value: summary.pendingRequests,
      detail: 'Awaiting stock check & review',
    },
    {
      label: 'Approved Requests',
      value: summary.approvedRequests,
      detail: 'Units allocated for hospital issue',
    },
    {
      label: 'Completed Requests',
      value: summary.completedRequests,
      detail: 'Delivered and signed off',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Administration Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Bengaluru Regional Blood Bank (IST · UTC+05:30) — live donor screening, inventory, and hospital requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/donors')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-900 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Manage Donors</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/inventory')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-rose-50 whitespace-nowrap"
          >
            <Droplets className="h-3.5 w-3.5 text-rose-800" aria-hidden="true" />
            <span>Record Donation</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/requests')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-rose-50 whitespace-nowrap"
          >
            <ClipboardList className="h-3.5 w-3.5 text-rose-800" aria-hidden="true" />
            <span>Review Requests</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/reports')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-rose-50 whitespace-nowrap"
          >
            <FileBarChart2 className="h-3.5 w-3.5 text-rose-800" aria-hidden="true" />
            <span>Reports</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={downloadingZip}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-rose-800" aria-hidden="true" />
            <span>{downloadingZip ? 'Preparing ZIP...' : 'Source (.zip)'}</span>
          </button>
        </div>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {kpi.value}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">{kpi.detail}</p>
          </div>
        ))}
      </div>

      {/* Chart + Recent Donors */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Blood Group Availability
              </h2>
              <p className="text-xs text-slate-500">
                Current verified units in storage (amber indicates low stock at or below threshold)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/inventory')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-800 hover:underline whitespace-nowrap"
            >
              <span>Open Inventory</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-5">
            <BarChart
              items={inventory.map((i) => ({
                label: i.blood_group,
                value: i.units_available,
                threshold: i.low_stock_threshold,
              }))}
              unitLabel="units"
              highlightLow
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Donor Registrations
              </h2>
              <p className="text-xs text-slate-500">
                Screening status tracked separately from registration
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/donors')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-800 hover:underline whitespace-nowrap"
            >
              <span>All Donors</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {recentDonors.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No donor registrations yet.</p>
            ) : (
              recentDonors.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{d.full_name}</p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{d.donor_code}</span> · {d.blood_group} · {formatDateIN(d.registration_date)}
                    </p>
                  </div>
                  <ScreeningStatusLabel status={d.medical_screening_status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Blood Requests Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Blood Requests
            </h2>
            <p className="text-xs text-slate-500">Latest Bengaluru hospital and seeker blood allocation requests</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/requests')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-800 hover:underline whitespace-nowrap"
          >
            <span>Manage Requests</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {recentRequests.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No blood requests logged"
              description="Submitted hospital and blood seeker requests will appear here for review."
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Request ID</th>
                  <th className="py-2.5 pr-4">Patient</th>
                  <th className="py-2.5 pr-4">Group</th>
                  <th className="py-2.5 pr-4 text-right">Units</th>
                  <th className="py-2.5 pr-4">Hospital &amp; Location</th>
                  <th className="py-2.5 pr-4">Date (DD-MM-YYYY)</th>
                  <th className="py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentRequests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs font-medium text-slate-700">{r.request_code}</td>
                    <td className="py-3 pr-4 font-medium text-slate-900">{r.patient_name}</td>
                    <td className="py-3 pr-4 font-mono font-semibold text-rose-800">{r.required_blood_group}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-800">{r.units_requested}</td>
                    <td className="py-3 pr-4 text-slate-600">
                      {r.hospital_name} · {r.location}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500 tabular-nums">{formatDateIN(r.request_date)}</td>
                    <td className="py-3 text-right">
                      <RequestStatusLabel status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
