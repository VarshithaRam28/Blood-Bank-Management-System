import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import { BLOOD_GROUPS, type BloodGroup, type Donation, type Donor, type ScreeningStatus } from '../types';
import { formatDateIN, getTodayISTInput, validateIndianMobile } from '../utils/formatters';
import {
  ConfirmDialog,
  EmptyState,
  LoadingSkeleton,
  Modal,
  ScreeningStatusLabel,
} from '../components/ui';

interface DonorFormState {
  full_name: string;
  age: string;
  gender: 'Male' | 'Female' | 'Other';
  blood_group: BloodGroup;
  contact_number: string;
  email: string;
  address: string;
  registration_date: string;
  medical_screening_status: ScreeningStatus;
  screening_notes: string;
}

const emptyForm = (): DonorFormState => ({
  full_name: '',
  age: '28',
  gender: 'Male',
  blood_group: 'O+',
  contact_number: '',
  email: '',
  address: '',
  registration_date: getTodayISTInput(),
  medical_screening_status: 'pending_screening',
  screening_notes: '',
});

export function DonorManagementPage() {
  const [donors, setDonors] = useState<Donor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [search, setSearch] = useState('');
  const [bloodGroupFilter, setBloodGroupFilter] = useState<string>('');
  const [screeningFilter, setScreeningFilter] = useState<string>('');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingDonor, setEditingDonor] = useState<Donor | null>(null);
  const [form, setForm] = useState<DonorFormState>(emptyForm());
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [detailDonor, setDetailDonor] = useState<Donor | null>(null);
  const [detailDonations, setDetailDonations] = useState<Donation[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Donor | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDonors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (bloodGroupFilter) params.set('blood_group', bloodGroupFilter);
      if (screeningFilter) params.set('screening_status', screeningFilter);
      const res = await apiFetch<{ donors: Donor[] }>(`/donors?${params.toString()}`);
      setDonors(res.donors);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load donors.');
    } finally {
      setLoading(false);
    }
  }, [search, bloodGroupFilter, screeningFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDonors();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadDonors]);

  function openAddModal() {
    setEditingDonor(null);
    setForm(emptyForm());
    setFormError('');
    setFormModalOpen(true);
  }

  function openEditModal(donor: Donor) {
    setEditingDonor(donor);
    setForm({
      full_name: donor.full_name,
      age: String(donor.age),
      gender: donor.gender,
      blood_group: donor.blood_group,
      contact_number: donor.contact_number,
      email: donor.email,
      address: donor.address,
      registration_date: donor.registration_date,
      medical_screening_status: donor.medical_screening_status,
      screening_notes: donor.screening_notes || '',
    });
    setFormError('');
    setFormModalOpen(true);
  }

  async function openDetailModal(donor: Donor) {
    setDetailDonor(donor);
    setDetailDonations([]);
    setDetailLoading(true);
    try {
      const res = await apiFetch<{ donor: Donor; donations: Donation[] }>(`/donors/${donor.id}`);
      setDetailDonor(res.donor);
      setDetailDonations(res.donations);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load donor history.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSaveDonor(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    const phoneCheck = validateIndianMobile(form.contact_number);
    if (!phoneCheck.valid) {
      setFormError(phoneCheck.error || 'Invalid Indian mobile number.');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ...form,
        contact_number: phoneCheck.formatted,
        age: Number(form.age),
      };
      if (editingDonor) {
        await apiFetch(`/donors/${editingDonor.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setFeedback(`Updated donor ${form.full_name}.`);
      } else {
        await apiFetch('/donors', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback(`Registered new donor ${form.full_name}.`);
      }
      setFormModalOpen(false);
      await loadDonors();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save donor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await apiFetch(`/donors/${deleteTarget.id}`, { method: 'DELETE' });
      setFeedback(`Deleted donor ${deleteTarget.full_name} (${deleteTarget.donor_code}).`);
      setDeleteTarget(null);
      await loadDonors();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete donor.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Donor Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Registration records are tracked separately from medical screening clearance. Only Screened Eligible donors may donate.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-900 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Donor</span>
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

      {/* Search & Filters */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by donor name, ID, or email..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={bloodGroupFilter}
            onChange={(e) => setBloodGroupFilter(e.target.value)}
            aria-label="Filter by blood group"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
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
            value={screeningFilter}
            onChange={(e) => setScreeningFilter(e.target.value)}
            aria-label="Filter by screening status"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-700 focus:outline-none"
          >
            <option value="">All Screening Statuses</option>
            <option value="eligible">Screened Eligible</option>
            <option value="pending_screening">Pending Screening</option>
            <option value="deferred">Medically Deferred</option>
          </select>
        </div>
      </div>

      {/* Donors Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : donors.length === 0 ? (
          <EmptyState
            title="No matching donors found"
            description="Adjust your search filters or register a new blood donor."
            actionLabel="Add Donor"
            onAction={openAddModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Donor ID</th>
                  <th className="py-2.5 pr-4">Full Name</th>
                  <th className="py-2.5 pr-4">Age / Gender</th>
                  <th className="py-2.5 pr-4">Group</th>
                  <th className="py-2.5 pr-4">Contact</th>
                  <th className="py-2.5 pr-4">Screening Status</th>
                  <th className="py-2.5 pr-4 text-right">Donations</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {donors.map((donor) => (
                  <tr key={donor.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs font-medium text-slate-700">
                      {donor.donor_code}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{donor.full_name}</p>
                      <p className="text-xs text-slate-500">{donor.email}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600 tabular-nums">
                      {donor.age} yrs · {donor.gender}
                    </td>
                    <td className="py-3 pr-4 font-mono font-bold text-rose-800">{donor.blood_group}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">{donor.contact_number}</td>
                    <td className="py-3 pr-4">
                      <ScreeningStatusLabel status={donor.medical_screening_status} />
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {donor.donation_count ?? 0} ({donor.total_units_donated ?? 0}u)
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openDetailModal(donor)}
                          title="View Details & History"
                          className="rounded-md p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(donor)}
                          title="Edit Donor & Screening"
                          className="rounded-md p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(donor)}
                          title="Delete Donor"
                          className="rounded-md p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Donor Modal */}
      <Modal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingDonor ? `Edit Donor (${editingDonor.donor_code})` : 'Register New Donor'}
        subtitle="Registration records personal info; medical screening determines donation eligibility."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveDonor} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Age (18–65)</label>
              <input
                type="number"
                required
                min={18}
                max={65}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as DonorFormState['gender'] })}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Blood Group</label>
              <select
                value={form.blood_group}
                onChange={(e) => setForm({ ...form, blood_group: e.target.value as BloodGroup })}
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
              <label className="block text-xs font-medium text-slate-700">Indian Mobile (+91)</label>
              <input
                type="tel"
                required
                placeholder="+91 90000 10000"
                value={form.contact_number}
                onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                required
                placeholder="donor@sample.in"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Registration Date</label>
              <input
                type="date"
                required
                disabled={Boolean(editingDonor)}
                value={form.registration_date}
                onChange={(e) => setForm({ ...form, registration_date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Address (Bengaluru, Karnataka)</label>
              <input
                type="text"
                required
                placeholder="No. 24, 11th Main, Jayanagar, Bengaluru, Karnataka – 560011"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 border-t border-slate-100 pt-3">
              <label className="block text-xs font-medium text-slate-700">
                Medical Screening Status (Separate from Registration)
              </label>
              <select
                value={form.medical_screening_status}
                onChange={(e) =>
                  setForm({ ...form, medical_screening_status: e.target.value as ScreeningStatus })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              >
                <option value="pending_screening">Pending Screening (Registered Only — Not Cleared)</option>
                <option value="eligible">Screened Eligible (Cleared for Donation)</option>
                <option value="deferred">Medically Deferred (Ineligible)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Clinical Screening Notes {form.medical_screening_status !== 'pending_screening' && '(Required)'}
              </label>
              <textarea
                rows={2}
                required={form.medical_screening_status !== 'pending_screening'}
                value={form.screening_notes}
                onChange={(e) => setForm({ ...form, screening_notes: e.target.value })}
                placeholder="Haemoglobin reading, blood pressure, or deferral reason..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-rose-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setFormModalOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-rose-800 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-900 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingDonor ? 'Save Changes' : 'Register Donor'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Donor Details & Donation History Modal */}
      <Modal
        open={Boolean(detailDonor)}
        onClose={() => setDetailDonor(null)}
        title={detailDonor ? `${detailDonor.full_name} (${detailDonor.donor_code})` : 'Donor Details'}
        subtitle={detailDonor ? `${detailDonor.blood_group} · Registered ${formatDateIN(detailDonor.registration_date)}` : ''}
        maxWidth="max-w-2xl"
      >
        {detailDonor && (
          <div className="space-y-5">
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Demographics</p>
                <p className="font-medium text-slate-900">{detailDonor.age} yrs · {detailDonor.gender}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Medical Screening</p>
                <div className="mt-0.5">
                  <ScreeningStatusLabel status={detailDonor.medical_screening_status} />
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Contact</p>
                <p className="text-slate-800">{detailDonor.contact_number} · {detailDonor.email}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Address</p>
                <p className="text-slate-800">{detailDonor.address}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-slate-500">Screening Notes</p>
                <p className="text-slate-800">{detailDonor.screening_notes || 'No screening notes recorded yet.'}</p>
              </div>
            </div>

            <div>
              <h4 className="font-display text-sm font-semibold text-slate-900">Donation History</h4>
              {detailLoading ? (
                <div className="mt-3">
                  <LoadingSkeleton rows={3} />
                </div>
              ) : detailDonations.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No validated donations recorded for this donor.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3">Donation ID</th>
                        <th className="py-2 pr-3">Date (DD-MM-YYYY)</th>
                        <th className="py-2 pr-3 text-right">Units</th>
                        <th className="py-2 pr-3">Verified By</th>
                        <th className="py-2">Haemoglobin &amp; Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailDonations.map((dn) => (
                        <tr key={dn.id}>
                          <td className="py-2.5 pr-3 font-mono font-medium text-slate-800">{dn.donation_code}</td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-600">{formatDateIN(dn.donation_date)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-rose-800 tabular-nums">
                            {dn.units_donated}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700">{dn.screening_verified_by}</td>
                          <td className="py-2.5 text-slate-600">
                            {dn.hemoglobin_level ? `${dn.hemoglobin_level} · ` : ''}
                            {dn.notes || 'Standard collection'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete Donor Record"
        message={
          deleteTarget
            ? `Are you sure you want to delete donor ${deleteTarget.full_name} (${deleteTarget.donor_code})? Donors with logged donations cannot be deleted to preserve clinical audit records.`
            : ''
        }
        confirmLabel="Delete Donor"
        tone="danger"
      />
    </div>
  );
}
