import { Router } from 'express';
import crypto from 'node:crypto';
import { BLOOD_GROUPS, type BloodGroup, db, withTransaction } from './db.ts';
import {
  type AuthedRequest,
  createSession,
  hashPassword,
  requireAdmin,
  requireAuth,
  revokeSession,
  verifyPassword,
} from './auth.ts';
import { buildProjectZipBuffer, getProjectManifest } from './projectZip.ts';

export const apiRouter = Router();

function isValidBloodGroup(val: unknown): val is BloodGroup {
  return typeof val === 'string' && (BLOOD_GROUPS as readonly string[]).includes(val);
}

function isValidEmail(val: unknown): val is string {
  return typeof val === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function normalizeIndianMobile(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const cleaned = val.trim().replace(/[\s-]/g, '');
  let digits = '';
  if (cleaned.startsWith('+91')) {
    digits = cleaned.slice(3);
  } else if (cleaned.startsWith('91') && cleaned.length === 12) {
    digits = cleaned.slice(2);
  } else if (cleaned.length === 10) {
    digits = cleaned;
  } else {
    return null;
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return null;
  }
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}

function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function cleanStr(val: unknown, maxLen = 250): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function generateCode(prefix: string): string {
  const num = crypto.randomInt(1000, 9999);
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${num}${suffix}`;
}

apiRouter.get('/health', (_req, res) => {
  const row = db.prepare('SELECT 1 as ok').get() as { ok: number };
  res.json({ status: 'ok', database: row?.ok === 1 ? 'connected' : 'error', timezone: 'Asia/Kolkata' });
});

// Public Blood Group Search (accessible before and after sign-in)
apiRouter.get('/public/inventory', (req, res) => {
  const bloodGroup = cleanStr(req.query.blood_group, 10);
  const rows = db.prepare(`
    SELECT blood_group, units_available, low_stock_threshold, updated_at
    FROM blood_inventory
  `).all() as Array<{
    blood_group: BloodGroup;
    units_available: number;
    low_stock_threshold: number;
    updated_at: string;
  }>;

  const orderMap = new Map(BLOOD_GROUPS.map((bg, idx) => [bg, idx]));
  rows.sort((a, b) => (orderMap.get(a.blood_group) ?? 99) - (orderMap.get(b.blood_group) ?? 99));

  const enriched = rows.map((r) => ({
    ...r,
    stock_status:
      r.units_available === 0
        ? 'Unavailable'
        : r.units_available <= r.low_stock_threshold
        ? 'Low Stock'
        : 'Available',
  }));

  const filtered = bloodGroup && isValidBloodGroup(bloodGroup)
    ? enriched.filter((r) => r.blood_group === bloodGroup)
    : enriched;

  res.json({
    inventory: filtered,
    all_groups: enriched,
    blood_bank_info: {
      facility_name: 'Bengaluru Regional Blood Bank',
      address: 'No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      pin_code: '560027',
      emergency_phone: '+91 90000 00108 (Sample Emergency Desk)',
      donor_hours: 'Monday–Saturday, 9:00 AM–5:00 PM IST (UTC+05:30)',
      request_hours: 'Monday–Sunday, 24 hours (administrative request submission only)',
      hours: 'Donor Registration: Mon–Sat, 9:00 AM–5:00 PM IST · Blood Request Assistance: Mon–Sun, 24 hours (administrative submission only)',
      clinical_notice:
        'Inventory reflects verified whole-blood and red-cell units in cold storage at Bengaluru Regional Blood Bank (Asia/Kolkata, IST). Final patient cross-matching and compatibility verification are performed exclusively by licensed laboratory clinicians. Sample hospital references imply no official affiliation.',
    },
  });
});

// Auth status & First-Run Admin Claim
apiRouter.get('/auth/status', (_req, res) => {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
  const adminPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  res.json({
    adminExists: row.cnt > 0,
    adminPasscodeConfigured,
  });
});

apiRouter.post('/auth/claim-admin', (req, res) => {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    res.status(403).json({ error: 'Admin passcode is managed via server environment configuration.' });
    return;
  }

  const fullName = cleanStr(req.body.full_name, 120);
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const rawPhone = cleanStr(req.body.phone, 40);
  const normalizedPhone = rawPhone ? normalizeIndianMobile(rawPhone) : '';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (rawPhone && !normalizedPhone) {
    res.status(400).json({ error: 'Please enter a valid Indian mobile number in +91 XXXXX XXXXX format.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  try {
    const result = withTransaction(() => {
      const adminRow = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
      if (adminRow.cnt > 0) {
        return { error: 'An administrator account has already been configured.', status: 409 as const };
      }

      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existingEmail) {
        return { error: 'An account with this email already exists.', status: 409 as const };
      }

      const passwordHash = hashPassword(password);
      const inserted = db.prepare(`
        INSERT INTO users (full_name, email, password_hash, role, phone, address)
        VALUES (?, ?, ?, 'admin', ?, 'No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India')
      `).run(fullName, email, passwordHash, normalizedPhone || '');

      const userId = Number(inserted.lastInsertRowid);
      const user = db.prepare('SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE id = ?').get(userId);
      const token = createSession(userId);
      return { user, token, status: 201 as const };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({ token: result.token, user: result.user });
  } catch {
    res.status(500).json({ error: 'Failed to configure administrator account.' });
  }
});

apiRouter.post('/auth/admin-passcode', (req, res) => {
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (!configuredPasscode) {
    res.status(400).json({ error: 'Admin passcode mode is not configured on the server.' });
    return;
  }
  const passcode = typeof req.body.passcode === 'string' ? req.body.passcode.trim() : '';
  const a = Buffer.from(passcode);
  const b = Buffer.from(configuredPasscode);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: 'Invalid administrator passcode.' });
    return;
  }

  let adminUser = db.prepare("SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE role = 'admin' LIMIT 1").get();
  if (!adminUser) {
    const inserted = db.prepare(`
      INSERT INTO users (full_name, email, password_hash, role, phone, address)
      VALUES ('System Administrator', 'admin@bengalurubloodbank.in', ?, 'admin', '', 'No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India')
    `).run(hashPassword(crypto.randomBytes(24).toString('hex')));
    adminUser = db.prepare('SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE id = ?').get(Number(inserted.lastInsertRowid));
  }
  const userId = (adminUser as { id: number }).id;
  const token = createSession(userId);
  res.json({ token, user: adminUser });
});

apiRouter.post('/auth/register', (req, res) => {
  const fullName = cleanStr(req.body.full_name, 120);
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const phone = normalizeIndianMobile(req.body.phone);
  const address = cleanStr(req.body.address, 250);

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }
  if (!phone) {
    res.status(400).json({ error: 'Please provide a valid Indian mobile number (+91 XXXXX XXXXX).' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email is already registered.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const inserted = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, phone, address)
    VALUES (?, ?, ?, 'user', ?, ?)
  `).run(fullName, email, passwordHash, phone, address);

  const userId = Number(inserted.lastInsertRowid);
  const user = db.prepare('SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE id = ?').get(userId);
  const token = createSession(userId);
  res.status(201).json({ token, user });
});

apiRouter.post('/auth/login', (req, res) => {
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = db.prepare(`
    SELECT id, full_name, email, password_hash, role, phone, address, created_at
    FROM users
    WHERE email = ?
  `).get(email) as {
    id: number;
    full_name: string;
    email: string;
    password_hash: string;
    role: 'admin' | 'user';
    phone: string;
    address: string;
    created_at: string;
  } | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = createSession(row.id);
  res.json({
    token,
    user: {
      id: row.id,
      full_name: row.full_name,
      email: row.email,
      role: row.role,
      phone: row.phone ?? '',
      address: row.address ?? '',
      created_at: row.created_at,
    },
  });
});

apiRouter.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.tokenHash) {
    revokeSession(req.tokenHash);
  }
  res.json({ message: 'Signed out successfully.' });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

apiRouter.put('/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const fullName = cleanStr(req.body.full_name, 120);
  const rawPhone = cleanStr(req.body.phone, 40);
  const normalizedPhone = rawPhone ? normalizeIndianMobile(rawPhone) : '';
  const address = cleanStr(req.body.address, 250);

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (rawPhone && !normalizedPhone) {
    res.status(400).json({ error: 'Please enter a valid Indian mobile number (+91 XXXXX XXXXX).' });
    return;
  }

  db.prepare(`
    UPDATE users SET full_name = ?, phone = ?, address = ? WHERE id = ?
  `).run(fullName, normalizedPhone || '', address, req.user!.id);

  const updated = db.prepare('SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE id = ?').get(req.user!.id);
  res.json({ user: updated });
});

apiRouter.put('/auth/password', requireAuth, (req: AuthedRequest, res) => {
  const currentPassword = typeof req.body.current_password === 'string' ? req.body.current_password : '';
  const newPassword = typeof req.body.new_password === 'string' ? req.body.new_password : '';

  if (!currentPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and a new password (min 8 chars) are required.' });
    return;
  }

  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string } | undefined;
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.user!.id);
  res.json({ message: 'Password updated successfully.' });
});

// Admin Dashboard
apiRouter.get('/dashboard/admin', requireAuth, requireAdmin, (_req, res) => {
  const donorStats = db.prepare(`
    SELECT
      COUNT(*) as totalDonors,
      SUM(CASE WHEN medical_screening_status = 'eligible' THEN 1 ELSE 0 END) as eligibleDonors,
      SUM(CASE WHEN medical_screening_status = 'pending_screening' THEN 1 ELSE 0 END) as pendingScreeningDonors,
      SUM(CASE WHEN medical_screening_status = 'deferred' THEN 1 ELSE 0 END) as deferredDonors
    FROM donors
  `).get() as {
    totalDonors: number;
    eligibleDonors: number | null;
    pendingScreeningDonors: number | null;
    deferredDonors: number | null;
  };

  const inventorySum = db.prepare('SELECT COALESCE(SUM(units_available), 0) as totalUnits FROM blood_inventory').get() as { totalUnits: number };

  const requestStats = db.prepare(`
    SELECT
      COUNT(*) as totalRequests,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pendingRequests,
      SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) as approvedRequests,
      SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completedRequests,
      SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) as rejectedRequests
    FROM blood_requests
  `).get() as {
    totalRequests: number;
    pendingRequests: number | null;
    approvedRequests: number | null;
    completedRequests: number | null;
    rejectedRequests: number | null;
  };

  const inventory = db.prepare('SELECT blood_group, units_available, low_stock_threshold, updated_at FROM blood_inventory').all() as Array<{
    blood_group: BloodGroup;
    units_available: number;
    low_stock_threshold: number;
    updated_at: string;
  }>;
  const orderMap = new Map(BLOOD_GROUPS.map((bg, idx) => [bg, idx]));
  inventory.sort((a, b) => (orderMap.get(a.blood_group) ?? 99) - (orderMap.get(b.blood_group) ?? 99));

  const recentRequests = db.prepare(`
    SELECT id, request_code, patient_name, required_blood_group, units_requested, hospital_name, location, request_date, status, created_at
    FROM blood_requests
    ORDER BY id DESC
    LIMIT 6
  `).all();

  const recentDonors = db.prepare(`
    SELECT id, donor_code, full_name, age, gender, blood_group, medical_screening_status, registration_date
    FROM donors
    ORDER BY id DESC
    LIMIT 6
  `).all();

  res.json({
    summary: {
      totalDonors: donorStats.totalDonors ?? 0,
      eligibleDonors: donorStats.eligibleDonors ?? 0,
      pendingScreeningDonors: donorStats.pendingScreeningDonors ?? 0,
      deferredDonors: donorStats.deferredDonors ?? 0,
      totalAvailableUnits: inventorySum.totalUnits ?? 0,
      totalRequests: requestStats.totalRequests ?? 0,
      pendingRequests: requestStats.pendingRequests ?? 0,
      approvedRequests: requestStats.approvedRequests ?? 0,
      completedRequests: requestStats.completedRequests ?? 0,
      rejectedRequests: requestStats.rejectedRequests ?? 0,
    },
    inventory,
    recentRequests,
    recentDonors,
  });
});

// User / Blood Seeker Dashboard
apiRouter.get('/dashboard/user', requireAuth, (req: AuthedRequest, res) => {
  const stats = db.prepare(`
    SELECT
      COUNT(*) as totalRequests,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pendingRequests,
      SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) as approvedRequests,
      SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completedRequests,
      SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) as rejectedRequests
    FROM blood_requests
    WHERE user_id = ?
  `).get(req.user!.id) as {
    totalRequests: number;
    pendingRequests: number | null;
    approvedRequests: number | null;
    completedRequests: number | null;
    rejectedRequests: number | null;
  };

  const recentRequests = db.prepare(`
    SELECT id, request_code, patient_name, required_blood_group, units_requested, hospital_name, location, request_date, status, admin_notes, created_at
    FROM blood_requests
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 10
  `).all(req.user!.id);

  const inventory = db.prepare('SELECT blood_group, units_available, low_stock_threshold, updated_at FROM blood_inventory').all() as Array<{
    blood_group: BloodGroup;
    units_available: number;
    low_stock_threshold: number;
    updated_at: string;
  }>;
  const orderMap = new Map(BLOOD_GROUPS.map((bg, idx) => [bg, idx]));
  inventory.sort((a, b) => (orderMap.get(a.blood_group) ?? 99) - (orderMap.get(b.blood_group) ?? 99));

  res.json({
    summary: {
      totalRequests: stats.totalRequests ?? 0,
      pendingRequests: stats.pendingRequests ?? 0,
      approvedRequests: stats.approvedRequests ?? 0,
      completedRequests: stats.completedRequests ?? 0,
      rejectedRequests: stats.rejectedRequests ?? 0,
    },
    recentRequests,
    inventory,
  });
});

// Donor Management (Admin Only)
apiRouter.get('/donors', requireAuth, requireAdmin, (req, res) => {
  const search = cleanStr(req.query.search, 120);
  const bloodGroup = cleanStr(req.query.blood_group, 10);
  const screeningStatus = cleanStr(req.query.screening_status, 30);

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (search) {
    conditions.push('(full_name LIKE ? OR donor_code LIKE ? OR email LIKE ?)');
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern);
  }
  if (bloodGroup && isValidBloodGroup(bloodGroup)) {
    conditions.push('blood_group = ?');
    params.push(bloodGroup);
  }
  if (['pending_screening', 'eligible', 'deferred'].includes(screeningStatus)) {
    conditions.push('medical_screening_status = ?');
    params.push(screeningStatus);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const donors = db.prepare(`
    SELECT d.*,
      (SELECT COUNT(*) FROM donations dn WHERE dn.donor_id = d.id) as donation_count,
      (SELECT COALESCE(SUM(dn.units_donated), 0) FROM donations dn WHERE dn.donor_id = d.id) as total_units_donated
    FROM donors d
    ${whereClause}
    ORDER BY d.id DESC
  `).all(...params);

  res.json({ donors });
});

apiRouter.get('/donors/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid donor ID.' });
    return;
  }

  const donor = db.prepare('SELECT * FROM donors WHERE id = ?').get(id);
  if (!donor) {
    res.status(404).json({ error: 'Donor record not found.' });
    return;
  }

  const donations = db.prepare(`
    SELECT id, donation_code, blood_group, units_donated, donation_date, screening_verified_by, hemoglobin_level, notes, created_at
    FROM donations
    WHERE donor_id = ?
    ORDER BY donation_date DESC, id DESC
  `).all(id);

  res.json({ donor, donations });
});

apiRouter.post('/donors', requireAuth, requireAdmin, (req, res) => {
  const fullName = cleanStr(req.body.full_name, 120);
  const age = Number(req.body.age);
  const gender = cleanStr(req.body.gender, 20);
  const bloodGroup = cleanStr(req.body.blood_group, 10);
  const contactNumber = normalizeIndianMobile(req.body.contact_number);
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const address = cleanStr(req.body.address, 250);
  const registrationDate = cleanStr(req.body.registration_date, 20) || getTodayIST();
  const screeningStatus = cleanStr(req.body.medical_screening_status, 30) || 'pending_screening';
  const screeningNotes = cleanStr(req.body.screening_notes, 400);

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (!Number.isInteger(age) || age < 18 || age > 65) {
    res.status(400).json({ error: 'Donor age must be between 18 and 65.' });
    return;
  }
  if (!['Male', 'Female', 'Other'].includes(gender)) {
    res.status(400).json({ error: 'Gender must be Male, Female, or Other.' });
    return;
  }
  if (!isValidBloodGroup(bloodGroup)) {
    res.status(400).json({ error: 'Invalid blood group selected.' });
    return;
  }
  if (!contactNumber) {
    res.status(400).json({ error: 'Valid Indian mobile number (+91 XXXXX XXXXX) is required.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
  if (address.length < 4) {
    res.status(400).json({ error: 'Address is required.' });
    return;
  }
  if (!['pending_screening', 'eligible', 'deferred'].includes(screeningStatus)) {
    res.status(400).json({ error: 'Invalid medical screening status.' });
    return;
  }
  if (screeningStatus !== 'pending_screening' && screeningNotes.length < 5) {
    res.status(400).json({ error: 'Clinical screening notes are required when marking a donor Eligible or Deferred.' });
    return;
  }

  const existingEmail = db.prepare('SELECT id FROM donors WHERE email = ?').get(email);
  if (existingEmail) {
    res.status(409).json({ error: 'A donor with this email address is already registered.' });
    return;
  }

  const donorCode = generateCode('DNR');
  const lastScreenedAt = screeningStatus === 'pending_screening' ? null : getTodayIST();

  const inserted = db.prepare(`
    INSERT INTO donors (
      donor_code, full_name, age, gender, blood_group, contact_number, email, address,
      medical_screening_status, screening_notes, last_screened_at, registration_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    donorCode, fullName, age, gender, bloodGroup, contactNumber, email, address,
    screeningStatus, screeningNotes, lastScreenedAt, registrationDate
  );

  const donor = db.prepare('SELECT * FROM donors WHERE id = ?').get(Number(inserted.lastInsertRowid));
  res.status(201).json({ donor });
});

apiRouter.put('/donors/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid donor ID.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM donors WHERE id = ?').get(id) as {
    id: number;
    medical_screening_status: string;
    last_screened_at: string | null;
  } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Donor not found.' });
    return;
  }

  const fullName = cleanStr(req.body.full_name, 120);
  const age = Number(req.body.age);
  const gender = cleanStr(req.body.gender, 20);
  const bloodGroup = cleanStr(req.body.blood_group, 10);
  const contactNumber = normalizeIndianMobile(req.body.contact_number);
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const address = cleanStr(req.body.address, 250);
  const screeningStatus = cleanStr(req.body.medical_screening_status, 30);
  const screeningNotes = cleanStr(req.body.screening_notes, 400);

  if (fullName.length < 2 || !Number.isInteger(age) || age < 18 || age > 65) {
    res.status(400).json({ error: 'Valid full name and age (18–65) are required.' });
    return;
  }
  if (!['Male', 'Female', 'Other'].includes(gender) || !isValidBloodGroup(bloodGroup)) {
    res.status(400).json({ error: 'Valid gender and blood group are required.' });
    return;
  }
  if (!contactNumber) {
    res.status(400).json({ error: 'Valid Indian mobile number (+91 XXXXX XXXXX) is required.' });
    return;
  }
  if (!isValidEmail(email) || address.length < 4) {
    res.status(400).json({ error: 'Valid email and address are required.' });
    return;
  }
  if (!['pending_screening', 'eligible', 'deferred'].includes(screeningStatus)) {
    res.status(400).json({ error: 'Invalid medical screening status.' });
    return;
  }
  if (screeningStatus !== 'pending_screening' && screeningNotes.length < 5) {
    res.status(400).json({ error: 'Clinical screening notes are required for Eligible or Deferred status.' });
    return;
  }

  const dupEmail = db.prepare('SELECT id FROM donors WHERE email = ? AND id != ?').get(email, id);
  if (dupEmail) {
    res.status(409).json({ error: 'Another donor is already using this email address.' });
    return;
  }

  const lastScreenedAt =
    screeningStatus === 'pending_screening'
      ? null
      : screeningStatus !== existing.medical_screening_status || !existing.last_screened_at
      ? getTodayIST()
      : existing.last_screened_at;

  db.prepare(`
    UPDATE donors
    SET full_name = ?, age = ?, gender = ?, blood_group = ?, contact_number = ?,
        email = ?, address = ?, medical_screening_status = ?, screening_notes = ?, last_screened_at = ?
    WHERE id = ?
  `).run(
    fullName, age, gender, bloodGroup, contactNumber, email, address,
    screeningStatus, screeningNotes, lastScreenedAt, id
  );

  const donor = db.prepare('SELECT * FROM donors WHERE id = ?').get(id);
  res.json({ donor });
});

apiRouter.delete('/donors/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid donor ID.' });
    return;
  }

  const donor = db.prepare('SELECT id, donor_code FROM donors WHERE id = ?').get(id);
  if (!donor) {
    res.status(404).json({ error: 'Donor not found.' });
    return;
  }

  const donationCount = db.prepare('SELECT COUNT(*) as cnt FROM donations WHERE donor_id = ?').get(id) as { cnt: number };
  if (donationCount.cnt > 0) {
    res.status(409).json({
      error: 'Cannot delete a donor with recorded blood donations. Clinical audit rules preserve donor traceability; update screening status to Deferred instead.',
    });
    return;
  }

  db.prepare('DELETE FROM donors WHERE id = ?').run(id);
  res.json({ message: 'Donor record deleted successfully.' });
});

// Blood Inventory & Validated Donations (Admin Only)
apiRouter.get('/inventory', requireAuth, requireAdmin, (req, res) => {
  const search = cleanStr(req.query.search, 20).toUpperCase();
  const filter = cleanStr(req.query.filter, 30);

  const rows = db.prepare(`
    SELECT bi.blood_group, bi.units_available, bi.low_stock_threshold, bi.updated_at,
      (SELECT COALESCE(SUM(units_donated), 0) FROM donations d WHERE d.blood_group = bi.blood_group) as total_donated_units,
      (SELECT COUNT(*) FROM donors dn WHERE dn.blood_group = bi.blood_group AND dn.medical_screening_status = 'eligible') as eligible_donors_count
    FROM blood_inventory bi
  `).all() as Array<{
    blood_group: BloodGroup;
    units_available: number;
    low_stock_threshold: number;
    updated_at: string;
    total_donated_units: number;
    eligible_donors_count: number;
  }>;

  const orderMap = new Map(BLOOD_GROUPS.map((bg, idx) => [bg, idx]));
  rows.sort((a, b) => (orderMap.get(a.blood_group) ?? 99) - (orderMap.get(b.blood_group) ?? 99));

  const enriched = rows
    .map((r) => ({
      ...r,
      stock_status:
        r.units_available === 0
          ? 'Unavailable'
          : r.units_available <= r.low_stock_threshold
          ? 'Low Stock'
          : 'Adequate',
    }))
    .filter((r) => {
      if (search && !r.blood_group.toUpperCase().includes(search)) return false;
      if (filter === 'low_stock') return r.units_available > 0 && r.units_available <= r.low_stock_threshold;
      if (filter === 'out_of_stock') return r.units_available === 0;
      if (filter === 'adequate') return r.units_available > r.low_stock_threshold;
      return true;
    });

  res.json({ inventory: enriched });
});

apiRouter.get('/inventory/transactions', requireAuth, requireAdmin, (req, res) => {
  const bloodGroup = cleanStr(req.query.blood_group, 10);
  const txType = cleanStr(req.query.transaction_type, 30);

  const conditions: string[] = [];
  const params: string[] = [];
  if (bloodGroup && isValidBloodGroup(bloodGroup)) {
    conditions.push('t.blood_group = ?');
    params.push(bloodGroup);
  }
  if (['DONATION_IN', 'REQUEST_ISSUE', 'REQUEST_REVERSAL', 'AUDIT_ADJUSTMENT', 'EXPIRED_REMOVAL'].includes(txType)) {
    conditions.push('t.transaction_type = ?');
    params.push(txType);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const transactions = db.prepare(`
    SELECT t.*, COALESCE(u.full_name, 'System Seed') as performed_by_name
    FROM inventory_transactions t
    LEFT JOIN users u ON u.id = t.performed_by
    ${whereClause}
    ORDER BY t.id DESC
    LIMIT 100
  `).all(...params);

  res.json({ transactions });
});

apiRouter.post('/donations', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const donorId = Number(req.body.donor_id);
  const unitsDonated = Number(req.body.units_donated);
  const donationDate = cleanStr(req.body.donation_date, 20) || getTodayIST();
  const screeningVerifiedBy = cleanStr(req.body.screening_verified_by, 120);
  const hemoglobinLevel = cleanStr(req.body.hemoglobin_level, 40);
  const notes = cleanStr(req.body.notes, 300);

  if (!Number.isInteger(donorId) || donorId <= 0) {
    res.status(400).json({ error: 'Please select a valid registered donor.' });
    return;
  }
  if (!Number.isInteger(unitsDonated) || unitsDonated < 1 || unitsDonated > 2) {
    res.status(400).json({ error: 'Validated donation units must be 1 or 2 units per session.' });
    return;
  }
  if (screeningVerifiedBy.length < 3) {
    res.status(400).json({ error: 'Verifying clinician name is required to record a donation.' });
    return;
  }

  const outcome = withTransaction(() => {
    const donor = db.prepare('SELECT id, donor_code, full_name, blood_group, medical_screening_status FROM donors WHERE id = ?').get(donorId) as {
      id: number;
      donor_code: string;
      full_name: string;
      blood_group: BloodGroup;
      medical_screening_status: string;
    } | undefined;

    if (!donor) {
      return { status: 404 as const, error: 'Selected donor does not exist.' };
    }
    if (donor.medical_screening_status !== 'eligible') {
      return {
        status: 400 as const,
        error: `Donor ${donor.full_name} (${donor.donor_code}) is currently '${donor.medical_screening_status}'. Complete medical screening and mark Eligible before recording a donation.`,
      };
    }

    const donationCode = generateCode('DON');
    const inserted = db.prepare(`
      INSERT INTO donations (
        donation_code, donor_id, blood_group, units_donated, donation_date,
        screening_verified_by, hemoglobin_level, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      donationCode, donor.id, donor.blood_group, unitsDonated, donationDate,
      screeningVerifiedBy, hemoglobinLevel, notes, req.user!.id
    );

    db.prepare(`
      UPDATE blood_inventory
      SET units_available = units_available + ?, updated_at = datetime('now')
      WHERE blood_group = ?
    `).run(unitsDonated, donor.blood_group);

    const inv = db.prepare('SELECT units_available FROM blood_inventory WHERE blood_group = ?').get(donor.blood_group) as { units_available: number };

    db.prepare(`
      INSERT INTO inventory_transactions (
        blood_group, transaction_type, units_delta, balance_after, reference_type, reference_id, reason, performed_by
      ) VALUES (?, 'DONATION_IN', ?, ?, 'donation', ?, ?, ?)
    `).run(
      donor.blood_group,
      unitsDonated,
      inv.units_available,
      Number(inserted.lastInsertRowid),
      `Validated donation ${donationCode} from ${donor.donor_code} (Verified by ${screeningVerifiedBy})`,
      req.user!.id
    );

    const donation = db.prepare('SELECT * FROM donations WHERE id = ?').get(Number(inserted.lastInsertRowid));
    return { status: 201 as const, donation, balance_after: inv.units_available };
  });

  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  res.status(201).json(outcome);
});

apiRouter.post('/inventory/audit-adjustment', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const bloodGroup = cleanStr(req.body.blood_group, 10);
  const transactionType = cleanStr(req.body.transaction_type, 30);
  const unitsDelta = Number(req.body.units_delta);
  const reason = cleanStr(req.body.reason, 300);

  if (!isValidBloodGroup(bloodGroup)) {
    res.status(400).json({ error: 'Valid blood group is required.' });
    return;
  }
  if (!['AUDIT_ADJUSTMENT', 'EXPIRED_REMOVAL'].includes(transactionType)) {
    res.status(400).json({ error: 'Adjustment type must be AUDIT_ADJUSTMENT or EXPIRED_REMOVAL.' });
    return;
  }
  if (!Number.isInteger(unitsDelta) || unitsDelta === 0 || Math.abs(unitsDelta) > 50) {
    res.status(400).json({ error: 'Units delta must be a non-zero integer between -50 and 50.' });
    return;
  }
  if (transactionType === 'EXPIRED_REMOVAL' && unitsDelta > 0) {
    res.status(400).json({ error: 'Expired unit removal must reduce stock (negative units delta).' });
    return;
  }
  if (reason.length < 10) {
    res.status(400).json({ error: 'Please provide an audit reason of at least 10 characters.' });
    return;
  }

  const outcome = withTransaction(() => {
    const inv = db.prepare('SELECT units_available FROM blood_inventory WHERE blood_group = ?').get(bloodGroup) as { units_available: number };
    const nextBalance = inv.units_available + unitsDelta;
    if (nextBalance < 0) {
      return { status: 409 as const, error: `Insufficient stock in ${bloodGroup} (${inv.units_available} units available).` };
    }

    db.prepare(`
      UPDATE blood_inventory SET units_available = ?, updated_at = datetime('now') WHERE blood_group = ?
    `).run(nextBalance, bloodGroup);

    db.prepare(`
      INSERT INTO inventory_transactions (
        blood_group, transaction_type, units_delta, balance_after, reference_type, reference_id, reason, performed_by
      ) VALUES (?, ?, ?, ?, 'audit', NULL, ?, ?)
    `).run(bloodGroup, transactionType, unitsDelta, nextBalance, reason, req.user!.id);

    return { status: 200 as const, blood_group: bloodGroup, units_available: nextBalance };
  });

  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  res.json(outcome);
});

// Blood Request Management
apiRouter.get('/requests', requireAuth, (req: AuthedRequest, res) => {
  const status = cleanStr(req.query.status, 20);
  const bloodGroup = cleanStr(req.query.blood_group, 10);
  const search = cleanStr(req.query.search, 120);

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (req.user!.role !== 'admin') {
    conditions.push('br.user_id = ?');
    params.push(req.user!.id);
  }
  if (['Pending', 'Approved', 'Rejected', 'Completed'].includes(status)) {
    conditions.push('br.status = ?');
    params.push(status);
  }
  if (bloodGroup && isValidBloodGroup(bloodGroup)) {
    conditions.push('br.required_blood_group = ?');
    params.push(bloodGroup);
  }
  if (search) {
    conditions.push('(br.patient_name LIKE ? OR br.request_code LIKE ? OR br.hospital_name LIKE ?)');
    const p = `%${search}%`;
    params.push(p, p, p);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const requests = db.prepare(`
    SELECT br.*, COALESCE(u.full_name, 'Hospital Desk') as requester_name,
      bi.units_available as current_group_stock
    FROM blood_requests br
    LEFT JOIN users u ON u.id = br.user_id
    LEFT JOIN blood_inventory bi ON bi.blood_group = br.required_blood_group
    ${whereClause}
    ORDER BY br.id DESC
  `).all(...params);

  res.json({ requests });
});

apiRouter.post('/requests', requireAuth, (req: AuthedRequest, res) => {
  const patientName = cleanStr(req.body.patient_name, 120);
  const requiredBloodGroup = cleanStr(req.body.required_blood_group, 10);
  const unitsRequested = Number(req.body.units_requested);
  const hospitalName = cleanStr(req.body.hospital_name, 160);
  const contactNumber = normalizeIndianMobile(req.body.contact_number);
  const location = cleanStr(req.body.location, 160);
  const requestDate = cleanStr(req.body.request_date, 20) || getTodayIST();
  const additionalInfo = cleanStr(req.body.additional_info, 500);

  if (patientName.length < 2) {
    res.status(400).json({ error: 'Patient name is required.' });
    return;
  }
  if (!isValidBloodGroup(requiredBloodGroup)) {
    res.status(400).json({ error: 'Please select a valid required blood group.' });
    return;
  }
  if (!Number.isInteger(unitsRequested) || unitsRequested < 1 || unitsRequested > 20) {
    res.status(400).json({ error: 'Units requested must be between 1 and 20.' });
    return;
  }
  if (!contactNumber) {
    res.status(400).json({ error: 'Please enter a valid Indian mobile number (+91 XXXXX XXXXX).' });
    return;
  }
  if (hospitalName.length < 2 || location.length < 2) {
    res.status(400).json({ error: 'Hospital name and Bengaluru/Karnataka location are required.' });
    return;
  }

  const requestCode = generateCode('REQ');
  const inserted = db.prepare(`
    INSERT INTO blood_requests (
      request_code, user_id, patient_name, required_blood_group, units_requested,
      hospital_name, contact_number, location, request_date, additional_info, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(
    requestCode,
    req.user!.id,
    patientName,
    requiredBloodGroup,
    unitsRequested,
    hospitalName,
    contactNumber,
    location,
    requestDate,
    additionalInfo
  );

  const created = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(Number(inserted.lastInsertRowid));
  res.status(201).json({ request: created });
});

apiRouter.patch('/requests/:id/status', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const nextStatus = cleanStr(req.body.status, 20);
  const adminNotes = cleanStr(req.body.admin_notes, 400);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid request ID.' });
    return;
  }
  if (!['Approved', 'Rejected', 'Completed'].includes(nextStatus)) {
    res.status(400).json({ error: 'Status must be Approved, Rejected, or Completed.' });
    return;
  }

  const outcome = withTransaction(() => {
    const reqRow = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(id) as {
      id: number;
      request_code: string;
      patient_name: string;
      required_blood_group: BloodGroup;
      units_requested: number;
      status: 'Pending' | 'Approved' | 'Rejected' | 'Completed';
    } | undefined;

    if (!reqRow) {
      return { status: 404 as const, error: 'Blood request not found.' };
    }

    if (reqRow.status === 'Completed' || reqRow.status === 'Rejected') {
      return { status: 409 as const, error: `Request ${reqRow.request_code} is already ${reqRow.status} and cannot be modified.` };
    }

    if (reqRow.status === 'Pending' && nextStatus === 'Approved') {
      const inv = db.prepare('SELECT units_available FROM blood_inventory WHERE blood_group = ?').get(reqRow.required_blood_group) as {
        units_available: number;
      };
      if (inv.units_available < reqRow.units_requested) {
        return {
          status: 409 as const,
          error: `Insufficient ${reqRow.required_blood_group} stock to approve ${reqRow.request_code}: ${inv.units_available} unit(s) available, ${reqRow.units_requested} requested. Cross-group substitution is never automated.`,
        };
      }

      const nextBalance = inv.units_available - reqRow.units_requested;
      db.prepare(`
        UPDATE blood_inventory SET units_available = ?, updated_at = datetime('now') WHERE blood_group = ?
      `).run(nextBalance, reqRow.required_blood_group);

      db.prepare(`
        INSERT INTO inventory_transactions (
          blood_group, transaction_type, units_delta, balance_after, reference_type, reference_id, reason, performed_by
        ) VALUES (?, 'REQUEST_ISSUE', ?, ?, 'blood_request', ?, ?, ?)
      `).run(
        reqRow.required_blood_group,
        -reqRow.units_requested,
        nextBalance,
        reqRow.id,
        `Allocated ${reqRow.units_requested} unit(s) for approved request ${reqRow.request_code} (${reqRow.patient_name})`,
        req.user!.id
      );
    }

    if (reqRow.status === 'Approved' && nextStatus === 'Rejected') {
      const inv = db.prepare('SELECT units_available FROM blood_inventory WHERE blood_group = ?').get(reqRow.required_blood_group) as {
        units_available: number;
      };
      const nextBalance = inv.units_available + reqRow.units_requested;
      db.prepare(`
        UPDATE blood_inventory SET units_available = ?, updated_at = datetime('now') WHERE blood_group = ?
      `).run(nextBalance, reqRow.required_blood_group);

      db.prepare(`
        INSERT INTO inventory_transactions (
          blood_group, transaction_type, units_delta, balance_after, reference_type, reference_id, reason, performed_by
        ) VALUES (?, 'REQUEST_REVERSAL', ?, ?, 'blood_request', ?, ?, ?)
      `).run(
        reqRow.required_blood_group,
        reqRow.units_requested,
        nextBalance,
        reqRow.id,
        `Reversed allocation for cancelled/rejected request ${reqRow.request_code}`,
        req.user!.id
      );
    }

    if (nextStatus === 'Rejected' && adminNotes.length < 5) {
      return { status: 400 as const, error: 'Please provide clinical/operational notes explaining why the request is rejected.' };
    }

    db.prepare(`
      UPDATE blood_requests
      SET status = ?, admin_notes = ?, reviewed_by = ?, reviewed_at = datetime('now')
      WHERE id = ?
    `).run(nextStatus, adminNotes, req.user!.id, id);

    const updated = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(id);
    return { status: 200 as const, request: updated };
  });

  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  res.json({ request: outcome.request });
});

// Reports & Analytics (Admin Only)
apiRouter.get('/reports/analytics', requireAuth, requireAdmin, (_req, res) => {
  const donorOverview = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN medical_screening_status = 'eligible' THEN 1 ELSE 0 END) as eligible,
      SUM(CASE WHEN medical_screening_status = 'pending_screening' THEN 1 ELSE 0 END) as pending_screening,
      SUM(CASE WHEN medical_screening_status = 'deferred' THEN 1 ELSE 0 END) as deferred
    FROM donors
  `).get();

  const rawDonorDist = db.prepare(`
    SELECT blood_group, COUNT(*) as count
    FROM donors
    GROUP BY blood_group
  `).all() as Array<{ blood_group: BloodGroup; count: number }>;
  const donorDistMap = new Map(rawDonorDist.map((d) => [d.blood_group, d.count]));
  const bloodGroupDistribution = BLOOD_GROUPS.map((bg) => ({
    blood_group: bg,
    donors_count: donorDistMap.get(bg) ?? 0,
  }));

  const invRows = db.prepare('SELECT blood_group, units_available, low_stock_threshold FROM blood_inventory').all() as Array<{
    blood_group: BloodGroup;
    units_available: number;
    low_stock_threshold: number;
  }>;
  const invMap = new Map(invRows.map((i) => [i.blood_group, i]));
  const availableInventory = BLOOD_GROUPS.map((bg) => {
    const item = invMap.get(bg);
    return {
      blood_group: bg,
      units_available: item?.units_available ?? 0,
      low_stock_threshold: item?.low_stock_threshold ?? 5,
    };
  });

  const monthlyDonations = db.prepare(`
    SELECT strftime('%Y-%m', donation_date) as month,
      COUNT(*) as donation_sessions,
      COALESCE(SUM(units_donated), 0) as units_collected
    FROM donations
    GROUP BY strftime('%Y-%m', donation_date)
    ORDER BY month ASC
  `).all();

  const requestStats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) as approved,
      SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) as rejected,
      SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed,
      COALESCE(SUM(units_requested), 0) as total_units_requested,
      COALESCE(SUM(CASE WHEN status IN ('Approved', 'Completed') THEN units_requested ELSE 0 END), 0) as units_allocated
    FROM blood_requests
  `).get();

  const requestsByBloodGroup = db.prepare(`
    SELECT required_blood_group as blood_group,
      COUNT(*) as request_count,
      COALESCE(SUM(units_requested), 0) as units_requested,
      SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) as approved_count,
      SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) as rejected_count,
      SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed_count
    FROM blood_requests
    GROUP BY required_blood_group
  `).all();

  res.json({
    donorOverview,
    bloodGroupDistribution,
    availableInventory,
    monthlyDonations,
    requestStats,
    requestsByBloodGroup,
  });
});

apiRouter.get('/project/manifest', (_req, res) => {
  try {
    res.json(getProjectManifest());
  } catch {
    res.status(500).json({ error: 'Failed to inspect project files.' });
  }
});

apiRouter.get('/project/download-zip', async (_req, res) => {
  try {
    const zipBuffer = await buildProjectZipBuffer();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="bengaluru-blood-bank-source.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  } catch {
    res.status(500).json({ error: 'Failed to build project source ZIP.' });
  }
});
