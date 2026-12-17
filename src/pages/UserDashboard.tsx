import React, { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import type { User, UserDashboardData } from '../types';
import { formatDateIN } from '../utils/formatters';
import {
  EmptyState,
  LoadingSkeleton,
  RequestStatusLabel,
  StockStatusLabel,
} from '../components/ui';

export function UserDashboardPage({
  user,
  onNavigate,
}: {
  user: User;
  onNavigate: (path: string) => void;
}) {
  const [data, setData] = useState<UserDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch<UserDashboardData>('/dashboard/user')
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={6} />;

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        {error || 'Unable to load dashboard.'}
      </div>
    );
  }

  const { summary, recentRequests, inventory } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Welcome, {user.full_name}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Bengaluru Regional Blood Bank · Administrative blood request intake available 24 hours (IST).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/search')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-rose-50 whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5 text-rose-800" aria-hidden="true" />
            <span>Search Availability</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/requests')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-800 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-900 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Blood Request</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Submitted Requests</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {summary.totalRequests}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Pending Review</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-amber-700 tabular-nums">
            {summary.pendingRequests}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Approved &amp; Allocated</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
            {summary.approvedRequests}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Completed</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {summary.completedRequests}
          </p>
        </div>
      </div>

      {/* Live Inventory Snapshot */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Live Blood Group Stock Snapshot
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('/search')}
            className="text-xs font-semibold text-rose-800 hover:underline"
          >
            Detailed Search
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {inventory.map((item) => (
            <div key={item.blood_group} className="rounded-lg border border-slate-200 p-3 text-center">
              <p className="font-mono text-base font-bold text-rose-800">{item.blood_group}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {item.units_available}
              </p>
              <div className="mt-1 flex justify-center">
                <StockStatusLabel units={item.units_available} threshold={item.low_stock_threshold} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* User's Recent Requests */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            My Recent Blood Requests
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('/requests')}
            className="text-xs font-semibold text-rose-800 hover:underline"
          >
            View All &amp; Submit
          </button>
        </div>

        {recentRequests.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No blood requests submitted yet"
              description="Submit a request with patient, hospital, and required blood group details to track availability and approval."
              actionLabel="Submit Blood Request"
              onAction={() => onNavigate('/requests')}
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Request ID</th>
                  <th className="py-2.5 pr-4">Patient</th>
                  <th className="py-2.5 pr-4">Blood Group</th>
                  <th className="py-2.5 pr-4 text-right">Units</th>
                  <th className="py-2.5 pr-4">Hospital</th>
                  <th className="py-2.5 pr-4">Date (DD-MM-YYYY)</th>
                  <th className="py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-700">{r.request_code}</td>
                    <td className="py-3 pr-4 font-medium text-slate-900">{r.patient_name}</td>
                    <td className="py-3 pr-4 font-mono font-semibold text-rose-800">{r.required_blood_group}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{r.units_requested}</td>
                    <td className="py-3 pr-4 text-slate-600">{r.hospital_name}</td>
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
