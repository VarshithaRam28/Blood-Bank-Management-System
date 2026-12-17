-- Blood Bank Management System - MySQL 8.0 Schema
CREATE DATABASE IF NOT EXISTS blood_bank_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE blood_bank_db;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'user') NOT NULL DEFAULT 'user',
  phone VARCHAR(40) DEFAULT '',
  address VARCHAR(255) DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS donors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  donor_code VARCHAR(24) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  age INT NOT NULL,
  gender ENUM('Male', 'Female', 'Other') NOT NULL,
  blood_group ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') NOT NULL,
  contact_number VARCHAR(40) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  address VARCHAR(255) NOT NULL,
  medical_screening_status ENUM('pending_screening', 'eligible', 'deferred') NOT NULL DEFAULT 'pending_screening',
  screening_notes TEXT,
  last_screened_at DATE NULL,
  registration_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_donor_age CHECK (age BETWEEN 18 AND 65),
  INDEX idx_donors_blood_group (blood_group),
  INDEX idx_donors_screening (medical_screening_status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS blood_inventory (
  blood_group ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') PRIMARY KEY,
  units_available INT NOT NULL DEFAULT 0,
  low_stock_threshold INT NOT NULL DEFAULT 5,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_inventory_non_negative CHECK (units_available >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS donations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  donation_code VARCHAR(24) NOT NULL UNIQUE,
  donor_id INT NOT NULL,
  blood_group ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') NOT NULL,
  units_donated INT NOT NULL,
  donation_date DATE NOT NULL,
  screening_verified_by VARCHAR(120) NOT NULL,
  hemoglobin_level VARCHAR(40) DEFAULT '',
  notes TEXT,
  recorded_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_units_donated CHECK (units_donated BETWEEN 1 AND 2),
  CONSTRAINT fk_donations_donor FOREIGN KEY (donor_id) REFERENCES donors(id) ON DELETE RESTRICT,
  CONSTRAINT fk_donations_recorded_by FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_donations_date (donation_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS blood_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  request_code VARCHAR(24) NOT NULL UNIQUE,
  user_id INT NULL,
  patient_name VARCHAR(120) NOT NULL,
  required_blood_group ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') NOT NULL,
  units_requested INT NOT NULL,
  hospital_name VARCHAR(160) NOT NULL,
  contact_number VARCHAR(40) NOT NULL,
  location VARCHAR(160) NOT NULL,
  request_date DATE NOT NULL,
  additional_info TEXT,
  status ENUM('Pending', 'Approved', 'Rejected', 'Completed') NOT NULL DEFAULT 'Pending',
  admin_notes TEXT,
  reviewed_by INT NULL,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_units_requested CHECK (units_requested BETWEEN 1 AND 20),
  CONSTRAINT fk_requests_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_requests_status (status),
  INDEX idx_requests_group (required_blood_group)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  blood_group ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') NOT NULL,
  transaction_type ENUM('DONATION_IN', 'REQUEST_ISSUE', 'REQUEST_REVERSAL', 'AUDIT_ADJUSTMENT', 'EXPIRED_REMOVAL') NOT NULL,
  units_delta INT NOT NULL,
  balance_after INT NOT NULL,
  reference_type VARCHAR(40) NOT NULL,
  reference_id INT NULL,
  reason VARCHAR(255) NOT NULL,
  performed_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tx_inventory FOREIGN KEY (blood_group) REFERENCES blood_inventory(blood_group),
  CONSTRAINT fk_tx_user FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tx_group_created (blood_group, created_at)
) ENGINE=InnoDB;

INSERT IGNORE INTO blood_inventory (blood_group, units_available, low_stock_threshold) VALUES
  ('A+', 0, 5),
  ('A-', 0, 5),
  ('B+', 0, 5),
  ('B-', 0, 5),
  ('AB+', 0, 5),
  ('AB-', 0, 5),
  ('O+', 0, 5),
  ('O-', 0, 5);
