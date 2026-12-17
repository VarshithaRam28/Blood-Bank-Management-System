export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export type UserRole = 'admin' | 'user';
export type ScreeningStatus = 'pending_screening' | 'eligible' | 'deferred';
export type RequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Completed';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  phone: string;
  address: string;
  created_at: string;
}

export interface Donor {
  id: number;
  donor_code: string;
  full_name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  blood_group: BloodGroup;
  contact_number: string;
  email: string;
  address: string;
  medical_screening_status: ScreeningStatus;
  screening_notes: string;
  last_screened_at: string | null;
  registration_date: string;
  created_at: string;
  donation_count?: number;
  total_units_donated?: number;
}

export interface Donation {
  id: number;
  donation_code: string;
  donor_id: number;
  blood_group: BloodGroup;
  units_donated: number;
  donation_date: string;
  screening_verified_by: string;
  hemoglobin_level: string;
  notes: string;
  created_at: string;
}

export interface InventoryItem {
  blood_group: BloodGroup;
  units_available: number;
  low_stock_threshold: number;
  updated_at: string;
  stock_status?: 'Available' | 'Adequate' | 'Low Stock' | 'Unavailable';
  total_donated_units?: number;
  eligible_donors_count?: number;
}

export interface InventoryTransaction {
  id: number;
  blood_group: BloodGroup;
  transaction_type: 'DONATION_IN' | 'REQUEST_ISSUE' | 'REQUEST_REVERSAL' | 'AUDIT_ADJUSTMENT' | 'EXPIRED_REMOVAL';
  units_delta: number;
  balance_after: number;
  reference_type: string;
  reference_id: number | null;
  reason: string;
  performed_by_name: string;
  created_at: string;
}

export interface BloodRequest {
  id: number;
  request_code: string;
  user_id: number | null;
  requester_name?: string;
  patient_name: string;
  required_blood_group: BloodGroup;
  units_requested: number;
  hospital_name: string;
  contact_number: string;
  location: string;
  request_date: string;
  additional_info: string;
  status: RequestStatus;
  admin_notes: string;
  reviewed_at: string | null;
  created_at: string;
  current_group_stock?: number;
}

export interface BloodBankInfo {
  facility_name: string;
  address: string;
  city?: string;
  state?: string;
  country?: string;
  pin_code?: string;
  emergency_phone: string;
  donor_hours?: string;
  request_hours?: string;
  hours: string;
  clinical_notice: string;
}

export interface AdminDashboardData {
  summary: {
    totalDonors: number;
    eligibleDonors: number;
    pendingScreeningDonors: number;
    deferredDonors: number;
    totalAvailableUnits: number;
    totalRequests: number;
    pendingRequests: number;
    approvedRequests: number;
    completedRequests: number;
    rejectedRequests: number;
  };
  inventory: InventoryItem[];
  recentRequests: BloodRequest[];
  recentDonors: Donor[];
}

export interface UserDashboardData {
  summary: {
    totalRequests: number;
    pendingRequests: number;
    approvedRequests: number;
    completedRequests: number;
    rejectedRequests: number;
  };
  recentRequests: BloodRequest[];
  inventory: InventoryItem[];
}

export interface AnalyticsData {
  donorOverview: {
    total: number;
    eligible: number;
    pending_screening: number;
    deferred: number;
  };
  bloodGroupDistribution: Array<{ blood_group: BloodGroup; donors_count: number }>;
  availableInventory: Array<{ blood_group: BloodGroup; units_available: number; low_stock_threshold: number }>;
  monthlyDonations: Array<{ month: string; donation_sessions: number; units_collected: number }>;
  requestStats: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    completed: number;
    total_units_requested: number;
    units_allocated: number;
  };
  requestsByBloodGroup: Array<{
    blood_group: BloodGroup;
    request_count: number;
    units_requested: number;
    approved_count: number;
    rejected_count: number;
    completed_count: number;
  }>;
}
