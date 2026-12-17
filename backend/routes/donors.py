import secrets
from datetime import date
from flask import Blueprint, jsonify, request
from backend.auth_utils import BLOOD_GROUPS, admin_required, normalize_indian_mobile
from backend.db import db_transaction

donors_bp = Blueprint("donors", __name__, url_prefix="/api/donors")


def _donor_code():
    return f"DNR-{secrets.randbelow(9000) + 1000}"


@donors_bp.get("")
@admin_required
def list_donors():
    search = (request.args.get("search") or "").strip()
    blood_group = (request.args.get("blood_group") or "").strip()
    screening = (request.args.get("screening_status") or "").strip()

    conditions = []
    params = []
    if search:
        conditions.append("(d.full_name LIKE %s OR d.donor_code LIKE %s OR d.email LIKE %s)")
        like = f"%{search}%"
        params.extend([like, like, like])
    if blood_group in BLOOD_GROUPS:
        conditions.append("d.blood_group = %s")
        params.append(blood_group)
    if screening in ("pending_screening", "eligible", "deferred"):
        conditions.append("d.medical_screening_status = %s")
        params.append(screening)

    where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    with db_transaction() as (_, cur):
        cur.execute(
            f"""
            SELECT d.*,
              (SELECT COUNT(*) FROM donations dn WHERE dn.donor_id = d.id) AS donation_count,
              (SELECT COALESCE(SUM(dn.units_donated), 0) FROM donations dn WHERE dn.donor_id = d.id) AS total_units_donated
            FROM donors d
            {where_sql}
            ORDER BY d.id DESC
            """,
            tuple(params),
        )
        donors = cur.fetchall()
    return jsonify({"donors": donors})


@donors_bp.get("/<int:donor_id>")
@admin_required
def get_donor(donor_id: int):
    with db_transaction() as (_, cur):
        cur.execute("SELECT * FROM donors WHERE id = %s", (donor_id,))
        donor = cur.fetchone()
        if not donor:
            return jsonify({"error": "Donor not found."}), 404
        cur.execute("SELECT * FROM donations WHERE donor_id = %s ORDER BY donation_date DESC", (donor_id,))
        donations = cur.fetchall()
    return jsonify({"donor": donor, "donations": donations})


@donors_bp.post("")
@admin_required
def create_donor():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    age = int(data.get("age") or 0)
    gender = data.get("gender")
    blood_group = data.get("blood_group")
    contact_number = normalize_indian_mobile(data.get("contact_number") or "")
    email = (data.get("email") or "").strip().lower()
    address = (data.get("address") or "").strip()
    screening_status = data.get("medical_screening_status") or "pending_screening"
    screening_notes = (data.get("screening_notes") or "").strip()
    reg_date = data.get("registration_date") or date.today().isoformat()

    if len(full_name) < 2 or not (18 <= age <= 65) or gender not in ("Male", "Female", "Other"):
        return jsonify({"error": "Valid name, age (18-65), and gender required."}), 400
    if blood_group not in BLOOD_GROUPS or not email or not contact_number or not address:
        return jsonify({"error": "Valid blood group, Indian mobile (+91 XXXXX XXXXX), email, and address required."}), 400
    if screening_status not in ("pending_screening", "eligible", "deferred"):
        return jsonify({"error": "Invalid medical screening status."}), 400
    if screening_status != "pending_screening" and len(screening_notes) < 5:
        return jsonify({"error": "Clinical screening notes required when marking Eligible or Deferred."}), 400

    last_screened = None if screening_status == "pending_screening" else date.today().isoformat()

    with db_transaction() as (_, cur):
        cur.execute("SELECT id FROM donors WHERE email = %s", (email,))
        if cur.fetchone():
            return jsonify({"error": "Donor email already registered."}), 409

        cur.execute(
            """
            INSERT INTO donors (
              donor_code, full_name, age, gender, blood_group, contact_number, email, address,
              medical_screening_status, screening_notes, last_screened_at, registration_date
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                _donor_code(), full_name, age, gender, blood_group, contact_number, email, address,
                screening_status, screening_notes, last_screened, reg_date,
            ),
        )
        cur.execute("SELECT * FROM donors WHERE id = %s", (cur.lastrowid,))
        donor = cur.fetchone()
    return jsonify({"donor": donor}), 201


@donors_bp.put("/<int:donor_id>")
@admin_required
def update_donor(donor_id: int):
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    age = int(data.get("age") or 0)
    gender = data.get("gender")
    blood_group = data.get("blood_group")
    contact_number = normalize_indian_mobile(data.get("contact_number") or "")
    email = (data.get("email") or "").strip().lower()
    address = (data.get("address") or "").strip()
    screening_status = data.get("medical_screening_status") or "pending_screening"
    screening_notes = (data.get("screening_notes") or "").strip()

    if len(full_name) < 2 or not (18 <= age <= 65) or blood_group not in BLOOD_GROUPS or not contact_number:
        return jsonify({"error": "Valid donor details and Indian mobile (+91 XXXXX XXXXX) required."}), 400
    if screening_status != "pending_screening" and len(screening_notes) < 5:
        return jsonify({"error": "Clinical screening notes required for Eligible or Deferred status."}), 400

    last_screened = None if screening_status == "pending_screening" else date.today().isoformat()

    with db_transaction() as (_, cur):
        cur.execute("SELECT id FROM donors WHERE id = %s", (donor_id,))
        if not cur.fetchone():
            return jsonify({"error": "Donor not found."}), 404

        cur.execute(
            """
            UPDATE donors
            SET full_name=%s, age=%s, gender=%s, blood_group=%s, contact_number=%s,
                email=%s, address=%s, medical_screening_status=%s, screening_notes=%s, last_screened_at=%s
            WHERE id=%s
            """,
            (
                full_name, age, gender, blood_group, contact_number, email, address,
                screening_status, screening_notes, last_screened, donor_id,
            ),
        )
        cur.execute("SELECT * FROM donors WHERE id = %s", (donor_id,))
        donor = cur.fetchone()
    return jsonify({"donor": donor})


@donors_bp.delete("/<int:donor_id>")
@admin_required
def delete_donor(donor_id: int):
    with db_transaction() as (_, cur):
        cur.execute("SELECT COUNT(*) AS cnt FROM donations WHERE donor_id = %s", (donor_id,))
        if cur.fetchone()["cnt"] > 0:
            return jsonify({"error": "Cannot delete donor with recorded donations."}), 409
        cur.execute("DELETE FROM donors WHERE id = %s", (donor_id,))
        if cur.rowcount == 0:
            return jsonify({"error": "Donor not found."}), 404
    return jsonify({"message": "Donor deleted."})
