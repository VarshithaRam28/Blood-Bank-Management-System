-- Development & Testing Sample Data (Bengaluru, Karnataka, India — No hardcoded admin credentials)
USE blood_bank_db;

INSERT IGNORE INTO donors (
  donor_code, full_name, age, gender, blood_group, contact_number, email, address,
  medical_screening_status, screening_notes, last_screened_at, registration_date
) VALUES
  ('DNR-1001', 'Aarav Kulkarni', 29, 'Male', 'O+', '+91 90000 10001', 'aarav.kulkarni@sample.in', 'No. 24, 11th Main, Jayanagar 4th Block, Bengaluru, Karnataka – 560011', 'eligible', 'Hemoglobin 14.8 g/dL, cleared for whole blood.', '2026-10-05', '2026-08-14'),
  ('DNR-1002', 'Ananya Deshmukh', 34, 'Female', 'A+', '+91 90000 10002', 'ananya.d@sample.in', 'No. 88, 100 Feet Road, Indiranagar, Bengaluru, Karnataka – 560038', 'eligible', 'Hemoglobin 13.4 g/dL, cleared after routine screening.', '2026-11-02', '2026-09-01'),
  ('DNR-1003', 'Karthik Gowda', 41, 'Male', 'B+', '+91 90000 10003', 'karthik.g@sample.in', 'No. 42, 1st Cross, Koramangala 5th Block, Bengaluru, Karnataka – 560095', 'eligible', 'Hemoglobin 15.1 g/dL, annual clearance valid.', '2026-11-18', '2026-09-12'),
  ('DNR-1004', 'Priya Nair', 26, 'Female', 'AB-', '+91 90000 10004', 'priya.nair@sample.in', 'No. 19, Whitefield Main Road, Bengaluru, Karnataka – 560066', 'pending_screening', 'Registered online; awaiting clinic hemoglobin screening.', NULL, '2026-12-08'),
  ('DNR-1005', 'Rohan Shetty', 37, 'Male', 'O-', '+91 90000 10005', 'rohan.s@sample.in', 'No. 31, 6th Cross, Wilson Garden, Bengaluru, Karnataka – 560027', 'eligible', 'Hemoglobin 14.2 g/dL, universal red cell donor cleared.', '2026-12-01', '2026-10-19'),
  ('DNR-1006', 'Meera Iyer', 31, 'Female', 'A-', '+91 90000 10006', 'meera.iyer@sample.in', 'No. 105, Phase 1, Electronic City, Bengaluru, Karnataka – 560100', 'deferred', 'Temporary 60-day deferral due to mild iron deficiency.', '2026-11-25', '2026-10-28');

UPDATE blood_inventory SET units_available = 6 WHERE blood_group = 'O+';
UPDATE blood_inventory SET units_available = 6 WHERE blood_group = 'A+';
UPDATE blood_inventory SET units_available = 4 WHERE blood_group = 'B+';
UPDATE blood_inventory SET units_available = 3 WHERE blood_group = 'O-';

INSERT IGNORE INTO blood_requests (
  request_code, user_id, patient_name, required_blood_group, units_requested,
  hospital_name, contact_number, location, request_date, additional_info, status
) VALUES
  ('REQ-2001', NULL, 'Ramesh Babu', 'O+', 2, 'Victoria Hospital, Bengaluru', '+91 90000 20001', 'Jayanagar, Bengaluru, Karnataka', '2026-12-13', 'Scheduled orthopaedic surgery preparation (sample reference).', 'Pending'),
  ('REQ-2002', NULL, 'Lakshmi Narayanan', 'A-', 2, 'Bowring and Lady Curzon Hospital, Bengaluru', '+91 90000 20002', 'Indiranagar, Bengaluru, Karnataka', '2026-12-12', 'Haematology ward requirement (sample reference).', 'Pending');
