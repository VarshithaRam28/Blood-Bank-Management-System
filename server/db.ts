import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

const DB_PATH = path.resolve(process.cwd(), 'blood_bank_local.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'user')),
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS donors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donor_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL CHECK(age >= 18 AND age <= 65),
      gender TEXT NOT NULL CHECK(gender IN ('Male', 'Female', 'Other')),
      blood_group TEXT NOT NULL CHECK(blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      contact_number TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL,
      medical_screening_status TEXT NOT NULL DEFAULT 'pending_screening' CHECK(medical_screening_status IN ('pending_screening','eligible','deferred')),
      screening_notes TEXT DEFAULT '',
      last_screened_at TEXT,
      registration_date TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blood_inventory (
      blood_group TEXT PRIMARY KEY CHECK(blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      units_available INTEGER NOT NULL DEFAULT 0 CHECK(units_available >= 0),
      low_stock_threshold INTEGER NOT NULL DEFAULT 5,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donation_code TEXT NOT NULL UNIQUE,
      donor_id INTEGER NOT NULL REFERENCES donors(id) ON DELETE RESTRICT,
      blood_group TEXT NOT NULL CHECK(blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      units_donated INTEGER NOT NULL CHECK(units_donated >= 1 AND units_donated <= 2),
      donation_date TEXT NOT NULL,
      screening_verified_by TEXT NOT NULL,
      hemoglobin_level TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blood_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      patient_name TEXT NOT NULL,
      required_blood_group TEXT NOT NULL CHECK(required_blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      units_requested INTEGER NOT NULL CHECK(units_requested >= 1 AND units_requested <= 20),
      hospital_name TEXT NOT NULL,
      contact_number TEXT NOT NULL,
      location TEXT NOT NULL,
      request_date TEXT NOT NULL,
      additional_info TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Rejected','Completed')),
      admin_notes TEXT DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      blood_group TEXT NOT NULL REFERENCES blood_inventory(blood_group),
      transaction_type TEXT NOT NULL CHECK(transaction_type IN ('DONATION_IN','REQUEST_ISSUE','REQUEST_REVERSAL','AUDIT_ADJUSTMENT','EXPIRED_REMOVAL')),
      units_delta INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      reference_type TEXT NOT NULL,
      reference_id INTEGER,
      reason TEXT NOT NULL,
      performed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const insertGroup = db.prepare(`
    INSERT OR IGNORE INTO blood_inventory (blood_group, units_available, low_stock_threshold)
    VALUES (?, 0, 5)
  `);
  for (const bg of BLOOD_GROUPS) {
    insertGroup.run(bg);
  }

  migrateLegacyForeignSampleData();
  seedDevelopmentData();
}

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function migrateLegacyForeignSampleData() {
  const legacyDonor = db.prepare("SELECT id FROM donors WHERE contact_number LIKE '+1-555-%' LIMIT 1").get();
  if (!legacyDonor) return;

  withTransaction(() => {
    const donorUpdates: Array<[string, string, string, string, string]> = [
      ['DNR-1001', 'Aarav Kulkarni', '+91 90000 10001', 'aarav.kulkarni@sample.in', 'No. 24, 11th Main, Jayanagar 4th Block, Bengaluru, Karnataka – 560011'],
      ['DNR-1002', 'Ananya Deshmukh', '+91 90000 10002', 'ananya.d@sample.in', 'No. 88, 100 Feet Road, Indiranagar, Bengaluru, Karnataka – 560038'],
      ['DNR-1003', 'Karthik Gowda', '+91 90000 10003', 'karthik.g@sample.in', 'No. 42, 1st Cross, Koramangala 5th Block, Bengaluru, Karnataka – 560095'],
      ['DNR-1004', 'Priya Nair', '+91 90000 10004', 'priya.nair@sample.in', 'No. 19, Whitefield Main Road, Bengaluru, Karnataka – 560066'],
      ['DNR-1005', 'Rohan Shetty', '+91 90000 10005', 'rohan.s@sample.in', 'No. 31, 6th Cross, Wilson Garden, Bengaluru, Karnataka – 560027'],
      ['DNR-1006', 'Meera Iyer', '+91 90000 10006', 'meera.iyer@sample.in', 'No. 105, Phase 1, Electronic City, Bengaluru, Karnataka – 560100'],
      ['DNR-1007', 'Vikramaditya Rao', '+91 90000 10007', 'vikram.rao@sample.in', 'No. 54, 8th Cross, Malleshwaram, Bengaluru, Karnataka – 560003'],
      ['DNR-1008', 'Divya Hegde', '+91 90000 10008', 'divya.hegde@sample.in', 'No. 72, Sector 2, HSR Layout, Bengaluru, Karnataka – 560102'],
    ];

    const updDonor = db.prepare(`
      UPDATE donors SET full_name = ?, contact_number = ?, email = ?, address = ? WHERE donor_code = ?
    `);
    for (const [code, name, phone, email, addr] of donorUpdates) {
      updDonor.run(name, phone, email, addr, code);
    }

    const reqUpdates: Array<[string, string, string, string, string]> = [
      ['REQ-2001', 'Ramesh Babu', 'Victoria Hospital, Bengaluru', '+91 90000 20001', 'Jayanagar, Bengaluru, Karnataka'],
      ['REQ-2002', 'Lakshmi Narayanan', 'Bowring and Lady Curzon Hospital, Bengaluru', '+91 90000 20002', 'Indiranagar, Bengaluru, Karnataka'],
      ['REQ-2003', 'Siddharth Verma', "St. John's Medical College Hospital, Bengaluru", '+91 90000 20003', 'Koramangala, Bengaluru, Karnataka'],
      ['REQ-2004', 'Kavitha Murthy', 'Victoria Hospital, Bengaluru', '+91 90000 20004', 'Whitefield, Bengaluru, Karnataka'],
      ['REQ-2005', 'Prashanth Kumar', "St. John's Medical College Hospital, Bengaluru", '+91 90000 20005', 'Electronic City, Bengaluru, Karnataka'],
    ];

    const updReq = db.prepare(`
      UPDATE blood_requests SET patient_name = ?, hospital_name = ?, contact_number = ?, location = ? WHERE request_code = ?
    `);
    for (const [code, patient, hosp, phone, loc] of reqUpdates) {
      updReq.run(patient, hosp, phone, loc, code);
    }

    db.prepare("UPDATE donations SET screening_verified_by = 'Dr. R. Subramanian' WHERE screening_verified_by = 'Dr. R. Menon'").run();
    db.prepare("UPDATE donations SET screening_verified_by = 'Nurse K. Deepika' WHERE screening_verified_by = 'Nurse K. Alvarez'").run();
    db.prepare("UPDATE users SET address = 'No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India' WHERE address = 'Regional Blood Center Administration'").run();
  });
}

function seedDevelopmentData() {
  if (process.env.NODE_ENV === 'production' && process.env.SEED_SAMPLE_DATA !== 'true') {
    return;
  }
  const donorCount = db.prepare('SELECT COUNT(*) as cnt FROM donors').get() as { cnt: number };
  if (donorCount.cnt > 0) {
    return;
  }

  withTransaction(() => {
    const insertDonor = db.prepare(`
      INSERT INTO donors (
        donor_code, full_name, age, gender, blood_group, contact_number, email, address,
        medical_screening_status, screening_notes, last_screened_at, registration_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const sampleDonors = [
      ['DNR-1001', 'Aarav Kulkarni', 29, 'Male', 'O+', '+91 90000 10001', 'aarav.kulkarni@sample.in', 'No. 24, 11th Main, Jayanagar 4th Block, Bengaluru, Karnataka – 560011', 'eligible', 'Hemoglobin 14.8 g/dL, BP 118/76, cleared for whole blood.', '2026-10-05', '2026-08-14'],
      ['DNR-1002', 'Ananya Deshmukh', 34, 'Female', 'A+', '+91 90000 10002', 'ananya.d@sample.in', 'No. 88, 100 Feet Road, Indiranagar, Bengaluru, Karnataka – 560038', 'eligible', 'Hemoglobin 13.4 g/dL, cleared after routine screening.', '2026-11-02', '2026-09-01'],
      ['DNR-1003', 'Karthik Gowda', 41, 'Male', 'B+', '+91 90000 10003', 'karthik.g@sample.in', 'No. 42, 1st Cross, Koramangala 5th Block, Bengaluru, Karnataka – 560095', 'eligible', 'Hemoglobin 15.1 g/dL, annual donor clearance valid.', '2026-11-18', '2026-09-12'],
      ['DNR-1004', 'Priya Nair', 26, 'Female', 'AB-', '+91 90000 10004', 'priya.nair@sample.in', 'No. 19, Whitefield Main Road, Bengaluru, Karnataka – 560066', 'pending_screening', 'Registered online; awaiting in-clinic vitals and hemoglobin check.', null, '2026-12-08'],
      ['DNR-1005', 'Rohan Shetty', 37, 'Male', 'O-', '+91 90000 10005', 'rohan.s@sample.in', 'No. 31, 6th Cross, Wilson Garden, Bengaluru, Karnataka – 560027', 'eligible', 'Hemoglobin 14.2 g/dL, universal red cell donor cleared.', '2026-12-01', '2026-10-19'],
      ['DNR-1006', 'Meera Iyer', 31, 'Female', 'A-', '+91 90000 10006', 'meera.iyer@sample.in', 'No. 105, Phase 1, Electronic City, Bengaluru, Karnataka – 560100', 'deferred', 'Temporary 60-day deferral due to recent mild iron deficiency.', '2026-11-25', '2026-10-28'],
      ['DNR-1007', 'Vikramaditya Rao', 28, 'Male', 'B-', '+91 90000 10007', 'vikram.rao@sample.in', 'No. 54, 8th Cross, Malleshwaram, Bengaluru, Karnataka – 560003', 'eligible', 'Hemoglobin 14.6 g/dL, cleared for donation.', '2026-12-03', '2026-11-04'],
      ['DNR-1008', 'Divya Hegde', 33, 'Female', 'AB+', '+91 90000 10008', 'divya.hegde@sample.in', 'No. 72, Sector 2, HSR Layout, Bengaluru, Karnataka – 560102', 'eligible', 'Hemoglobin 13.7 g/dL, cleared for whole blood.', '2026-12-05', '2026-11-15']
    ];

    for (const d of sampleDonors) {
      insertDonor.run(...d);
    }

    const donorRows = db.prepare('SELECT id, blood_group FROM donors').all() as Array<{ id: number; blood_group: BloodGroup }>;
    const donorByBg = new Map<BloodGroup, number>();
    for (const row of donorRows) {
      donorByBg.set(row.blood_group, row.id);
    }

    const insertDonation = db.prepare(`
      INSERT INTO donations (
        donation_code, donor_id, blood_group, units_donated, donation_date,
        screening_verified_by, hemoglobin_level, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateInv = db.prepare(`
      UPDATE blood_inventory SET units_available = units_available + ?, updated_at = datetime('now')
      WHERE blood_group = ?
    `);
    const getBalance = db.prepare('SELECT units_available FROM blood_inventory WHERE blood_group = ?');
    const insertTx = db.prepare(`
      INSERT INTO inventory_transactions (
        blood_group, transaction_type, units_delta, balance_after, reference_type, reference_id, reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const seedDonations: Array<[string, BloodGroup, number, string, string, string, string]> = [
      ['DON-3001', 'O+', 2, '2026-09-18', 'Dr. R. Subramanian', '14.8 g/dL', 'Scheduled Bengaluru donor camp unit'],
      ['DON-3002', 'O+', 2, '2026-10-12', 'Dr. R. Subramanian', '14.9 g/dL', 'Repeat verified collection'],
      ['DON-3003', 'O+', 2, '2026-11-14', 'Nurse K. Deepika', '14.7 g/dL', 'Wilson Garden clinic walk-in donation'],
      ['DON-3004', 'A+', 2, '2026-10-08', 'Dr. R. Subramanian', '13.4 g/dL', 'Standard whole blood collection'],
      ['DON-3005', 'A+', 2, '2026-11-19', 'Nurse K. Deepika', '13.6 g/dL', 'Bengaluru hospital reserve'],
      ['DON-3006', 'A+', 2, '2026-12-04', 'Nurse K. Deepika', '13.5 g/dL', 'Morning donor clinic'],
      ['DON-3007', 'B+', 2, '2026-11-22', 'Dr. R. Subramanian', '15.1 g/dL', 'Standard collection'],
      ['DON-3008', 'B+', 2, '2026-12-06', 'Nurse K. Deepika', '15.0 g/dL', 'Standard collection'],
      ['DON-3009', 'O-', 2, '2026-12-02', 'Dr. R. Subramanian', '14.2 g/dL', 'Emergency universal stock reserve'],
      ['DON-3010', 'O-', 1, '2026-12-10', 'Nurse K. Deepika', '14.1 g/dL', 'Single unit collection'],
      ['DON-3011', 'B-', 2, '2026-12-05', 'Nurse K. Deepika', '14.6 g/dL', 'Standard collection'],
      ['DON-3012', 'AB+', 2, '2026-12-09', 'Dr. R. Subramanian', '13.7 g/dL', 'Standard collection'],
      ['DON-3013', 'AB+', 1, '2026-12-12', 'Dr. R. Subramanian', '13.8 g/dL', 'Single unit collection']
    ];

    for (const [code, bg, units, date, verifier, hb, notes] of seedDonations) {
      const donorId = donorByBg.get(bg);
      if (!donorId) continue;
      const res = insertDonation.run(code, donorId, bg, units, date, verifier, hb, notes);
      updateInv.run(units, bg);
      const bal = (getBalance.get(bg) as { units_available: number }).units_available;
      insertTx.run(bg, 'DONATION_IN', units, bal, 'donation', Number(res.lastInsertRowid), `Validated donation ${code} (${notes})`);
    }

    const insertRequest = db.prepare(`
      INSERT INTO blood_requests (
        request_code, user_id, patient_name, required_blood_group, units_requested,
        hospital_name, contact_number, location, request_date, additional_info, status, admin_notes, reviewed_at
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertRequest.run(
      'REQ-2001', 'Ramesh Babu', 'O+', 2, 'Victoria Hospital, Bengaluru', '+91 90000 20001',
      'Jayanagar, Bengaluru, Karnataka', '2026-12-13', 'Scheduled orthopaedic surgery preparation (sample reference).', 'Pending', '', null
    );
    insertRequest.run(
      'REQ-2002', 'Lakshmi Narayanan', 'A-', 2, 'Bowring and Lady Curzon Hospital, Bengaluru', '+91 90000 20002',
      'Indiranagar, Bengaluru, Karnataka', '2026-12-12', 'Urgent haematology ward requirement (sample reference).', 'Pending', '', null
    );
    insertRequest.run(
      'REQ-2003', 'Siddharth Verma', 'O-', 1, "St. John's Medical College Hospital, Bengaluru", '+91 90000 20003',
      'Koramangala, Bengaluru, Karnataka', '2026-12-10', 'Emergency surgical standby (sample reference).', 'Approved', 'Units reserved and verified for dispatch.', '2026-12-10 08:50:00'
    );
    insertRequest.run(
      'REQ-2004', 'Kavitha Murthy', 'B+', 1, 'Victoria Hospital, Bengaluru', '+91 90000 20004',
      'Whitefield, Bengaluru, Karnataka', '2026-12-08', 'Post-operative transfusion completed (sample reference).', 'Completed', 'Delivered and signed off by hospital blood desk.', '2026-12-08 11:15:00'
    );
    insertRequest.run(
      'REQ-2005', 'Prashanth Kumar', 'AB-', 2, "St. John's Medical College Hospital, Bengaluru", '+91 90000 20005',
      'Electronic City, Bengaluru, Karnataka', '2026-12-07', 'Request exceeded available AB- reserve at time of review.', 'Rejected', 'AB- stock currently depleted; hospital advised to check state blood exchange.', '2026-12-07 05:40:00'
    );
  });
}
