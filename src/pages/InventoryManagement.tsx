import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Droplets, History, Search, SlidersHorizontal } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import {
  BLOOD_GROUPS,
  type BloodGroup,
  type Donor,
  type InventoryItem,
  type InventoryTransaction,
} from '../types';
import { formatDateTimeIST, getTodayISTInput } from '../utils/formatters';
import { EmptyState, LoadingSkeleton, Modal, StockStatusLabel } from '../components/ui';

export function InventoryManagementPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [eligibleDonors, setEligibleDonors] = useState<Donor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [txGroupFilter, setTxGroupFilter] = useState('');

  // Donation Modal
  const [donationOpen, setDonationOpen] = useState(false);
  const [donorId, setDonorId] = useState('');
  const [unitsDonated, setUnitsDonated] = useState('1');
  const [donationDate, setDonationDate] = useState(getTodayISTInput());
  const [verifiedBy, setVerifiedBy] = useState('');
  const [hemoglobin, setHemoglobin] = useState('');
  const [donationNotes, setDonationNotes] = useState('');
  const [donationErr, setDonationErr] = useState('');
  const [submittingDonation, setSubmittingDonation] = useState(false);

  // Audit / Expired Removal Modal
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditGroup, setAuditGroup] = useState<BloodGroup>('O+');
  const [auditType, setAuditType] = useState<'EXPIRED_REMOVAL' | 'AUDIT_ADJUSTMENT'>('EXPIRED_REMOVAL');
  const [auditDelta, setAuditDelta] = useState('-1');
  const [auditReason, setAuditReason] = useState('');
  const [auditErr, setAuditErr] = useState('');
  const [submittingAudit, setSubmittingAudit] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const invParams = new URLSearchParams();
      if (search.trim()) invParams.set('search', search.trim());
      if (filter) invParams.set('filter', filter);

      const txParams = new URLSearchParams();
      if (txGroupFilter) txParams.set('blood_group', txGroupFilter);

      const [invRes, txRes, donorRes] = await Promise.all([
        apiFetch<{ inventory: InventoryItem[] }>(`/inventory?${invParams.toString()}`),
        apiFetch<{ transactions: InventoryTransaction[] }>(`/inventory/transactions?${txParams.toString()}`),
        apiFetch<{ donors: Donor[] }>('/donors?screening_status=eligible'),
      ]);

      setInventory(invRes.inventory);
      setTransactions(txRes.transactions);
      setEligibleDonors(donorRes.donors);
      if (donorRes.donors.length > 0 && !donorId) {
        setDonorId(String(donorRes.donors[0].id));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load blood inventory.');
    } finally {
      setLoading(false);
    }
  }, [search, filter, txGroupFilter, donorId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleRecordDonation(e: React.FormEvent) {
    e.preventDefault();
    setDonationErr('');
    setSubmittingDonation(true);
    try {
      await apiFetch('/donations', {
        method: 'POST',
        body: JSON.stringify({
          donor_id: Number(donorId),
          units_donated: Number(unitsDonated),
          donation_date: donationDate,
          screening_verified_by: verifiedBy,
          hemoglobin_level: hemoglobin,
          notes: donationNotes,
        }),
      });
      setDonationOpen(false);
      setVerifiedBy('');
      setHemoglobin('');
      setDonationNotes('');
      setFeedback('Validated donation recorded and inventory updated atomically.');
      await loadData();
    } catch (err) {
      setDonationErr(err instanceof ApiError ? err.message : 'Unable to record donation.');
    } finally {
      setSubmittingDonation(false);
    }
  }

  async function handleAuditAdjustment(e: React.FormEvent) {
    e.preventDefault();
    setAuditErr('');
    setSubmittingAudit(true);
    try {
      await apiFetch('/inventory/audit-adjustment', {
        method: 'POST',
        body: JSON.stringify({
          blood_group: auditGroup,
          transaction_type: auditType,
          units_delta: Number(auditDelta),
          reason: auditReason,
        }),
      });
      setAuditOpen(false);
      setAuditReason('');
      setFeedback(`Audited stock update applied to ${auditGroup}.`);
      await loadData();
    } catch (err) {
      setAuditErr(err instanceof ApiError ? err.message : 'Unable to apply adjustment.');
    } finally {
      setSubmittingAudit(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Blood Inventory Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Stock balances update exclusively through validated donor collections, approved hospital issues, and audited ledger adjustments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAuditErr('');
              setAuditOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-rose-50 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-4 w-4 text-rose-800" aria-hidden="true" />
            <span>Audited Adjustment</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDonationErr('');
              setDonationOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-900 whitespace-nowrap"
          >
            <Droplets className="h-4 w-4" aria-hidden="true" />
            <span>Record Validated Donation</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="text-xs font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter blood group (e.g. O+, AB-)..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-rose-700 focus:outline-none"
          />
        </div>
        <div>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter stock level"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
          >
            <option value="">All Stock Statuses</option>
            <option value="adequate">Adequate (&gt; 5 units)</option>
            <option value="low_stock">Low Stock Warning (1–5 units)</option>
            <option value="out_of_stock">Out of Stock (0 units)</option>
          </select>
        </div>
      </div>

      {/* 8 Blood Group Cards */}
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : inventory.length === 0 ? (
        <EmptyState
          title="No blood groups match your filter"
          description="Clear the search or stock status filter to inspect all eight blood groups."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch('');
            setFilter('');
          }}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {inventory.map((item) => (
            <div key={item.blood_group} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-2xl font-bold text-rose-800">{item.blood_group}</span>
                <StockStatusLabel units={item.units_available} threshold={item.low_stock_threshold} />
              </div>
              <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500">Available Units</span>
                <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {item.units_available}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>Eligible donors: {item.eligible_donors_count ?? 0}</span>
                <span>Threshold: {item.low_stock_threshold}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inventory History Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-rose-800" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Inventory Audit History
              </h2>
              <p className="text-xs text-slate-500">
                Immutable ledger of validated donations, hospital request issues, reversals, and expiry removals
              </p>
            </div>
          </div>

          <select
            value={txGroupFilter}
            onChange={(e) => setTxGroupFilter(e.target.value)}
            aria-label="Filter history by blood group"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-rose-700 focus:outline-none"
          >
            <option value="">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
        </div>

        {transactions.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No inventory transactions recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Timestamp (IST)</th>
                  <th className="py-2.5 pr-4">Group</th>
                  <th className="py-2.5 pr-4">Operation</th>
                  <th className="py-2.5 pr-4 text-right">Delta</th>
                  <th className="py-2.5 pr-4 text-right">Balance</th>
                  <th className="py-2.5 pr-4">Reason / Reference</th>
                  <th className="py-2.5">Performed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTimeIST(tx.created_at)}
                    </td>
                    <td className="py-3 pr-4 font-mono font-bold text-rose-800">{tx.blood_group}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-700">{tx.transaction_type}</td>
                    <td
                      className={`py-3 pr-4 text-right font-mono font-semibold tabular-nums ${
                        tx.units_delta > 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {tx.units_delta > 0 ? `+${tx.units_delta}` : tx.units_delta}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {tx.balance_after}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">{tx.reason}</td>
                    <td className="py-3 text-xs text-slate-600 whitespace-nowrap">{tx.performed_by_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Validated Donation Modal */}
      <Modal
        open={donationOpen}
        onClose={() => setDonationOpen(false)}
        title="Record Validated Blood Donation"
        subtitle="Only medically screened and Eligible donors appear here."
      >
        {eligibleDonors.length === 0 ? (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              No donors currently hold <strong>Screened Eligible</strong> status. Please complete medical screening in Donor Management before recording a donation.
            </p>
          </div>
        ) : (
          <form onSubmit={handleRecordDonation} className="space-y-4">
            {donationErr && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                {donationErr}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700">Screened Eligible Donor</label>
              <select
                required
                value={donorId}
                onChange={(e) => setDonorId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              >
                {eligibleDonors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.donor_code} — {d.full_name} ({d.blood_group})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Units Donated</label>
                <select
                  value={unitsDonated}
                  onChange={(e) => setUnitsDonated(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
                >
                  <option value="1">1 Unit (450 mL)</option>
                  <option value="2">2 Units (Double Red Cell)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Donation Date</label>
                <input
                  type="date"
                  required
                  value={donationDate}
                  onChange={(e) => setDonationDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Verifying Clinician</label>
                <input
                  type="text"
                  required
                  value={verifiedBy}
                  onChange={(e) => setVerifiedBy(e.target.value)}
                  placeholder="Dr. R. Subramanian"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Haemoglobin Level</label>
                <input
                  type="text"
                  value={hemoglobin}
                  onChange={(e) => setHemoglobin(e.target.value)}
                  placeholder="14.2 g/dL"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Collection Notes</label>
              <textarea
                rows={2}
                value={donationNotes}
                onChange={(e) => setDonationNotes(e.target.value)}
                placeholder="Standard clinic collection, sterile bag seal verified..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDonationOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingDonation}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-800 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-900 disabled:opacity-50"
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>{submittingDonation ? 'Recording...' : 'Record & Credit Stock'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Audited Adjustment Modal */}
      <Modal
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="Audited Stock Adjustment"
        subtitle="Document expired unit removals or cold-storage reconciliation with a mandatory audit reason."
      >
        <form onSubmit={handleAuditAdjustment} className="space-y-4">
          {auditErr && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {auditErr}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Blood Group</label>
              <select
                value={auditGroup}
                onChange={(e) => setAuditGroup(e.target.value as BloodGroup)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Adjustment Type</label>
              <select
                value={auditType}
                onChange={(e) => setAuditType(e.target.value as 'EXPIRED_REMOVAL' | 'AUDIT_ADJUSTMENT')}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              >
                <option value="EXPIRED_REMOVAL">Expired Unit Removal</option>
                <option value="AUDIT_ADJUSTMENT">Audited Reconciliation</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Units Delta (use negative number to remove, e.g. -1)
            </label>
            <input
              type="number"
              required
              value={auditDelta}
              onChange={(e) => setAuditDelta(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Mandatory Audit Reason (min. 10 characters)
            </label>
            <textarea
              rows={2}
              required
              minLength={10}
              value={auditReason}
              onChange={(e) => setAuditReason(e.target.value)}
              placeholder="e.g., Unit bag #B-402 reached 42-day shelf-life expiration and discarded per protocol."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setAuditOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingAudit}
              className="rounded-lg bg-rose-800 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-900 disabled:opacity-50"
            >
              {submittingAudit ? 'Applying...' : 'Log Audited Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
