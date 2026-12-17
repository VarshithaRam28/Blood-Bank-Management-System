import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import type { AnalyticsData } from '../types';
import { BarChart, LoadingSkeleton } from '../components/ui';
import { formatDateIN, formatMonthIN, getTodayISTInput } from '../utils/formatters';

export function ReportsAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch<AnalyticsData>('/reports/analytics')
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load analytics.'))
      .finally(() => setLoading(false));
  }, []);

  function handleDownloadCsv() {
    if (!data) return;
    const todayFormatted = formatDateIN(getTodayISTInput());
    const lines = [
      ['Blood Center', 'Bengaluru Regional Blood Bank', 'City: Bengaluru, Karnataka', 'Country: IN'].join(','),
      ['Report Date (DD-MM-YYYY)', todayFormatted, 'Time Zone: Asia/Kolkata (IST)', 'Currency: INR (₹)'].join(','),
      ['Section', 'Metric / Blood Group', 'Value 1', 'Value 2'].join(','),
      ['Donors', 'Total Registered', data.donorOverview.total, ''].join(','),
      ['Donors', 'Screened Eligible', data.donorOverview.eligible, ''].join(','),
      ['Donors', 'Pending Screening', data.donorOverview.pending_screening, ''].join(','),
      ['Donors', 'Deferred', data.donorOverview.deferred, ''].join(','),
      ...data.availableInventory.map((i) =>
        ['Inventory', i.blood_group, i.units_available, `Threshold:${i.low_stock_threshold}`].join(',')
      ),
      ...data.monthlyDonations.map((m) =>
        ['Monthly Donations', formatMonthIN(m.month), `${m.units_collected} units`, `${m.donation_sessions} sessions`].join(',')
      ),
      ['Requests', 'Total', data.requestStats.total, ''].join(','),
      ['Requests', 'Pending', data.requestStats.pending, ''].join(','),
      ['Requests', 'Approved', data.requestStats.approved, ''].join(','),
      ['Requests', 'Completed', data.requestStats.completed, ''].join(','),
      ['Requests', 'Rejected', data.requestStats.rejected, ''].join(','),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bengaluru-blood-bank-analytics-${todayFormatted}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingSkeleton rows={6} />;

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        {error || 'Analytics unavailable.'}
      </div>
    );
  }

  const maxMonthlyUnits = Math.max(1, ...data.monthlyDonations.map((m) => m.units_collected));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Bengaluru Regional Blood Bank · Asia/Kolkata (IST) · Real-time metrics from verified donations, inventory, and blood requests.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-rose-50 whitespace-nowrap"
        >
          <Download className="h-4 w-4 text-rose-800" aria-hidden="true" />
          <span>Export CSV Report</span>
        </button>
      </div>

      {/* Donor & Request Top Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Registered Donors</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {data.donorOverview.total}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.donorOverview.eligible} eligible · {data.donorOverview.pending_screening} pending · {data.donorOverview.deferred} deferred
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Inventory Units</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-rose-800 tabular-nums">
            {data.availableInventory.reduce((acc, i) => acc + i.units_available, 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across 8 tracked blood groups</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Approved &amp; Completed Requests</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
            {(data.requestStats.approved ?? 0) + (data.requestStats.completed ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.requestStats.units_allocated} units allocated of {data.requestStats.total_units_requested} requested
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Rejected Requests</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-red-700 tabular-nums">
            {data.requestStats.rejected}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.requestStats.pending} request(s) currently pending review
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Donor Blood Group Distribution
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">Registered donors grouped by blood type</p>
          <div className="mt-5">
            <BarChart
              items={data.bloodGroupDistribution.map((d) => ({
                label: d.blood_group,
                value: d.donors_count,
              }))}
              unitLabel="donors"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Available Blood Inventory
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">Current cold-storage stock vs low-stock threshold</p>
          <div className="mt-5">
            <BarChart
              items={data.availableInventory.map((i) => ({
                label: i.blood_group,
                value: i.units_available,
                threshold: i.low_stock_threshold,
              }))}
              unitLabel="units"
              highlightLow
            />
          </div>
        </div>
      </div>

      {/* Monthly Donation Statistics */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Monthly Donation Statistics
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Validated units collected per calendar month (IST)
        </p>

        {data.monthlyDonations.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No donation sessions recorded yet.</p>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="flex items-end gap-4 border-b border-slate-200 pb-4 pt-6 lg:col-span-7">
              {data.monthlyDonations.map((m) => {
                const heightPct = Math.max(12, Math.round((m.units_collected / maxMonthlyUnits) * 140));
                const monthLabel = formatMonthIN(m.month);
                return (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {m.units_collected}u
                    </span>
                    <div
                      className="w-full max-w-12 rounded-t-md bg-rose-700 transition-all"
                      style={{ height: `${heightPct}px` }}
                      title={`${monthLabel}: ${m.units_collected} units (${m.donation_sessions} sessions)`}
                    />
                    <span className="font-mono text-xs text-slate-500">{monthLabel}</span>
                  </div>
                );
              })}
            </div>

            <div className="overflow-x-auto lg:col-span-5">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 pr-3 text-right">Sessions</th>
                    <th className="py-2 text-right">Units Collected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.monthlyDonations.map((m) => (
                    <tr key={m.month}>
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-800">{formatMonthIN(m.month)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {m.donation_sessions}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-rose-800">
                        {m.units_collected}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Request Breakdown Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Blood Request Statistics by Blood Group
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Summary of total requests, requested units, approvals, rejections, and completed deliveries
        </p>

        {data.requestsByBloodGroup.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No blood requests recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Blood Group</th>
                  <th className="py-2.5 pr-4 text-right">Requests</th>
                  <th className="py-2.5 pr-4 text-right">Units Requested</th>
                  <th className="py-2.5 pr-4 text-right">Approved</th>
                  <th className="py-2.5 pr-4 text-right">Completed</th>
                  <th className="py-2.5 text-right">Rejected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.requestsByBloodGroup.map((row) => (
                  <tr key={row.blood_group}>
                    <td className="py-3 pr-4 font-mono font-bold text-rose-800">{row.blood_group}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{row.request_count}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{row.units_requested}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-emerald-700">
                      {row.approved_count}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-800">
                      {row.completed_count}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-red-700">
                      {row.rejected_count}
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
