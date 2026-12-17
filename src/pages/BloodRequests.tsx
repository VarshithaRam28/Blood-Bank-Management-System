import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, Plus, Search, X } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import { BLOOD_GROUPS, type BloodGroup, type BloodRequest, type RequestStatus, type User } from '../types';
import {
  formatDateIN,
  formatDateTimeIST,
  getTodayISTInput,
  validateIndianMobile,
} from '../utils/formatters';
import {
  ConfirmDialog,
  EmptyState,
  LoadingSkeleton,
  Modal,
  RequestStatusLabel,
} from '../components/ui';

export function BloodRequestsPage({
  user,
  prefillBloodGroup,
}: {
  user: User;
  prefillBloodGroup?: BloodGroup;
}) {
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [search, setSearch] = useState('');

  // New Request Modal
  const [createOpen, setCreateOpen] = useState(Boolean(prefillBloodGroup));
  const [patientName, setPatientName] = useState('');
  const [requiredGroup, setRequiredGroup] = useState<BloodGroup>(prefillBloodGroup || 'O+');
  const [unitsRequested, setUnitsRequested] = useState('1');
  const [hospitalName, setHospitalName] = useState('');
  const [contactNumber, setContactNumber] = useState(user.phone || '');
  const [location, setLocation] = useState('');
  const [requestDate, setRequestDate] = useState(() => getTodayISTInput());
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [createErr, setCreateErr] = useState('');
  const [creating, setCreating] = useState(false);

  // Detail Modal
  const [detailReq, setDetailReq] = useState<BloodRequest | null>(null);

  // Admin Review Confirmation Dialog
  const [actionTarget, setActionTarget] = useState<{
    req: BloodRequest;
    nextStatus: 'Approved' | 'Rejected' | 'Completed';
  } | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (groupFilter) params.set('blood_group', groupFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiFetch<{ requests: BloodRequest[] }>(`/requests?${params.toString()}`);
      setRequests(res.requests);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load blood requests.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, groupFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRequests();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadRequests]);

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault();
    setCreateErr('');
    const phoneCheck = validateIndianMobile(contactNumber);
    if (!phoneCheck.valid) {
      setCreateErr(phoneCheck.error || 'Enter a valid +91 mobile number.');
      return;
    }

    setCreating(true);
    try {
      await apiFetch('/requests', {
        method: 'POST',
        body: JSON.stringify({
          patient_name: patientName,
          required_blood_group: requiredGroup,
          units_requested: Number(unitsRequested),
          hospital_name: hospitalName,
          contact_number: phoneCheck.formatted,
          location,
          request_date: requestDate,
          additional_info: additionalInfo,
        }),
      });
      setCreateOpen(false);
      setPatientName('');
      setHospitalName('');
      setLocation('');
      setRequestDate(getTodayISTInput());
      setAdditionalInfo('');
      setFeedback('Blood request submitted and queued for Bengaluru Regional Blood Bank review.');
      await loadRequests();
    } catch (err) {
      setCreateErr(err instanceof ApiError ? err.message : 'Failed to submit blood request.');
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmStatusChange() {
    if (!actionTarget) return;
    setReviewing(true);
    setError('');
    try {
      await apiFetch(`/requests/${actionTarget.req.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: actionTarget.nextStatus,
          admin_notes: adminNotes,
        }),
      });
      setFeedback(
        `Request ${actionTarget.req.request_code} marked as ${actionTarget.nextStatus}.`
      );
      setActionTarget(null);
      setAdminNotes('');
      await loadRequests();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update request status.');
      setActionTarget(null);
    } finally {
      setReviewing(false);
    }
  }

  const isAdmin = user.role === 'admin';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {isAdmin ? 'Blood Request Management' : 'My Blood Requests'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isAdmin
              ? 'Approving a request atomically deducts exact blood group inventory. Cross-group compatibility decisions are never automated.'
              : 'Submit hospital blood requests and track approval, allocation, and completion status.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateErr('');
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-900 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Submit Blood Request</span>
        </button>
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

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Request ID, patient, or hospital..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-rose-700 focus:outline-none"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="Filter by required blood group"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
          >
            <option value="">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by request status"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
          >
            <option value="">All Statuses</option>
            {(['Pending', 'Approved', 'Completed', 'Rejected'] as RequestStatus[]).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : requests.length === 0 ? (
          <EmptyState
            title="No blood requests found"
            description={
              isAdmin
                ? 'No requests match your current filters.'
                : 'You have not submitted any blood requests yet.'
            }
            actionLabel="Submit Blood Request"
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Request ID</th>
                  <th className="py-2.5 pr-4">Patient</th>
                  <th className="py-2.5 pr-4">Group</th>
                  <th className="py-2.5 pr-4 text-right">Units</th>
                  <th className="py-2.5 pr-4">Hospital &amp; Location</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs font-medium text-slate-700">
                      {r.request_code}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{r.patient_name}</p>
                      <p className="font-mono text-xs text-slate-500">{r.contact_number}</p>
                    </td>
                    <td className="py-3 pr-4 font-mono font-bold text-rose-800">
                      {r.required_blood_group}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-900">
                      {r.units_requested}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      <p className="font-medium text-slate-800">{r.hospital_name}</p>
                      <p className="text-xs text-slate-500">{r.location}</p>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateIN(r.request_date)}
                    </td>
                    <td className="py-3 pr-4">
                      <RequestStatusLabel status={r.status} />
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailReq(r)}
                          title="View Details"
                          className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        {isAdmin && r.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setAdminNotes('Verified stock availability and approved for issue.');
                                setActionTarget({ req: r, nextStatus: 'Approved' });
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAdminNotes('');
                                setActionTarget({ req: r, nextStatus: 'Rejected' });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        {isAdmin && r.status === 'Approved' && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdminNotes('Units delivered to hospital blood desk.');
                              setActionTarget({ req: r, nextStatus: 'Completed' });
                            }}
                            className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Submit Blood Request Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Submit Blood Request"
        subtitle="Specify patient, required exact blood group, and hospital delivery details."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateRequest} className="space-y-4">
          {createErr && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {createErr}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Patient Name</label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Full patient name"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Required Blood Group</label>
              <select
                value={requiredGroup}
                onChange={(e) => setRequiredGroup(e.target.value as BloodGroup)}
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
              <label className="block text-xs font-medium text-slate-700">Units Requested (1–20)</label>
              <input
                type="number"
                required
                min={1}
                max={20}
                value={unitsRequested}
                onChange={(e) => setUnitsRequested(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Request Date</label>
              <input
                type="date"
                required
                value={requestDate}
                onChange={(e) => setRequestDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Hospital Name (Sample Reference)</label>
              <input
                type="text"
                required
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                placeholder="Victoria Hospital, Bengaluru"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Indian Mobile Number</label>
              <input
                type="tel"
                required
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="+91 90000 20000"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Hospital Location / Bengaluru Locality</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Jayanagar, Bengaluru, Karnataka"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Additional Clinical Information</label>
              <textarea
                rows={2}
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                placeholder="Ward number, scheduled surgery date, or clinician contact..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-rose-800 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-900 disabled:opacity-50"
            >
              {creating ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Request Details Modal */}
      <Modal
        open={Boolean(detailReq)}
        onClose={() => setDetailReq(null)}
        title={detailReq ? `Blood Request ${detailReq.request_code}` : 'Request Details'}
        subtitle={detailReq ? `Submitted ${formatDateIN(detailReq.request_date)}` : ''}
      >
        {detailReq && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="font-mono text-xl font-bold text-rose-800">
                {detailReq.required_blood_group} · {detailReq.units_requested} unit(s)
              </span>
              <RequestStatusLabel status={detailReq.status} />
            </div>

            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Patient Name</dt>
                <dd className="font-medium text-slate-900">{detailReq.patient_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Contact Number</dt>
                <dd className="font-mono text-slate-800">{detailReq.contact_number}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Hospital</dt>
                <dd className="font-medium text-slate-900">{detailReq.hospital_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Location</dt>
                <dd className="text-slate-800">{detailReq.location}</dd>
              </div>
              {detailReq.reviewed_at && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Reviewed At (IST)</dt>
                  <dd className="font-mono text-xs text-slate-800 tabular-nums">
                    {formatDateTimeIST(detailReq.reviewed_at)}
                  </dd>
                </div>
              )}
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Additional Information</dt>
                <dd className="mt-0.5 text-slate-700">{detailReq.additional_info || 'None provided'}</dd>
              </div>
              {detailReq.admin_notes && (
                <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-xs font-medium text-slate-500">Blood Bank Review Notes</dt>
                  <dd className="mt-1 text-slate-800">{detailReq.admin_notes}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </Modal>

      {/* Admin Action Confirmation */}
      <ConfirmDialog
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        onConfirm={handleConfirmStatusChange}
        loading={reviewing}
        tone={actionTarget?.nextStatus === 'Rejected' ? 'danger' : 'primary'}
        title={
          actionTarget
            ? `${actionTarget.nextStatus} Request ${actionTarget.req.request_code}`
            : 'Update Request'
        }
        message={
          actionTarget?.nextStatus === 'Approved'
            ? `Approving ${actionTarget.req.request_code} will atomically deduct ${actionTarget.req.units_requested} unit(s) of ${actionTarget.req.required_blood_group} from verified inventory (current stock: ${actionTarget.req.current_group_stock ?? 0} unit(s)).`
            : actionTarget?.nextStatus === 'Rejected'
            ? `Rejecting ${actionTarget.req.request_code} requires clinical/operational notes explaining the decision.`
            : `Mark ${actionTarget?.req.request_code} as Completed after hospital delivery verification.`
        }
        confirmLabel={`Confirm ${actionTarget?.nextStatus ?? ''}`}
      >
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Review Notes {actionTarget?.nextStatus === 'Rejected' ? '(Required, min 5 chars)' : '(Optional)'}
          </label>
          <textarea
            rows={2}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder="Document allocation or rejection rationale..."
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
