import secrets
from datetime import date
from flask import Blueprint, g, jsonify, request
from backend.auth_utils import BLOOD_GROUPS, admin_required, login_required, normalize_indian_mobile
from backend.db import db_transaction

requests_bp = Blueprint("requests", __name__, url_prefix="/api/requests")


@requests_bp.get("")
@login_required
def list_requests():
    with db_transaction() as (_, cur):
        if g.role == "admin":
            cur.execute(
                """
                SELECT br.*, bi.units_available AS current_group_stock
                FROM blood_requests br
                LEFT JOIN blood_inventory bi ON bi.blood_group = br.required_blood_group
                ORDER BY br.id DESC
                """
            )
        else:
            cur.execute(
                """
                SELECT br.*, bi.units_available AS current_group_stock
                FROM blood_requests br
                LEFT JOIN blood_inventory bi ON bi.blood_group = br.required_blood_group
                WHERE br.user_id = %s
                ORDER BY br.id DESC
                """,
                (g.user_id,),
            )
        rows = cur.fetchall()
    return jsonify({"requests": rows})


@requests_bp.post("")
@login_required
def create_request():
    data = request.get_json(silent=True) or {}
    patient_name = (data.get("patient_name") or "").strip()
    blood_group = data.get("required_blood_group")
    units = int(data.get("units_requested") or 0)
    hospital_name = (data.get("hospital_name") or "").strip()
    contact_number = normalize_indian_mobile(data.get("contact_number") or "")
    location = (data.get("location") or "").strip()
    request_date = data.get("request_date") or date.today().isoformat()
    additional_info = (data.get("additional_info") or "").strip()

    if len(patient_name) < 2 or blood_group not in BLOOD_GROUPS or not (1 <= units <= 20):
        return jsonify({"error": "Valid patient name, blood group, and units (1-20) required."}), 400
    if not hospital_name or not contact_number or not location:
        return jsonify({"error": "Hospital name, Indian mobile (+91 XXXXX XXXXX), and location required."}), 400

    code = f"REQ-{secrets.randbelow(9000) + 1000}"
    with db_transaction() as (_, cur):
        cur.execute(
            """
            INSERT INTO blood_requests (
              request_code, user_id, patient_name, required_blood_group, units_requested,
              hospital_name, contact_number, location, request_date, additional_info, status
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'Pending')
            """,
            (code, g.user_id, patient_name, blood_group, units, hospital_name, contact_number, location, request_date, additional_info),
        )
        cur.execute("SELECT * FROM blood_requests WHERE id = %s", (cur.lastrowid,))
        created = cur.fetchone()
    return jsonify({"request": created}), 201


@requests_bp.patch("/<int:req_id>/status")
@admin_required
def update_status(req_id: int):
    data = request.get_json(silent=True) or {}
    next_status = data.get("status")
    admin_notes = (data.get("admin_notes") or "").strip()

    if next_status not in ("Approved", "Rejected", "Completed"):
        return jsonify({"error": "Invalid target status."}), 400

    with db_transaction() as (_, cur):
        cur.execute("SELECT * FROM blood_requests WHERE id = %s FOR UPDATE", (req_id,))
        req_row = cur.fetchone()
        if not req_row:
            return jsonify({"error": "Request not found."}), 404
        if req_row["status"] in ("Completed", "Rejected"):
            return jsonify({"error": f"Request is already {req_row['status']}."}), 409

        if req_row["status"] == "Pending" and next_status == "Approved":
            cur.execute("SELECT units_available FROM blood_inventory WHERE blood_group = %s FOR UPDATE", (req_row["required_blood_group"],))
            inv = cur.fetchone()
            if inv["units_available"] < req_row["units_requested"]:
                return jsonify({"error": "Insufficient exact blood group stock to approve request."}), 409

            next_bal = inv["units_available"] - req_row["units_requested"]
            cur.execute("UPDATE blood_inventory SET units_available = %s WHERE blood_group = %s", (next_bal, req_row["required_blood_group"]))
            cur.execute(
                """
                INSERT INTO inventory_transactions (blood_group, transaction_type, units_delta, balance_after, reference_type, reference_id, reason, performed_by)
                VALUES (%s, 'REQUEST_ISSUE', %s, %s, 'blood_request', %s, %s, %s)
                """,
                (req_row["required_blood_group"], -req_row["units_requested"], next_bal, req_id, f"Issued for {req_row['request_code']}", g.user_id),
            )

        if next_status == "Rejected" and len(admin_notes) < 5:
            return jsonify({"error": "Rejection notes (min 5 chars) required."}), 400

        cur.execute(
            "UPDATE blood_requests SET status = %s, admin_notes = %s, reviewed_by = %s, reviewed_at = NOW() WHERE id = %s",
            (next_status, admin_notes, g.user_id, req_id),
        )
        cur.execute("SELECT * FROM blood_requests WHERE id = %s", (req_id,))
        updated = cur.fetchone()
    return jsonify({"request": updated})
