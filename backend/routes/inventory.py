import secrets
from datetime import date
from flask import Blueprint, g, jsonify, request
from backend.auth_utils import BLOOD_GROUPS, admin_required
from backend.db import db_transaction

inventory_bp = Blueprint("inventory", __name__)


@inventory_bp.get("/api/public/inventory")
def public_inventory():
    bg_filter = (request.args.get("blood_group") or "").strip()
    with db_transaction() as (_, cur):
        cur.execute("SELECT blood_group, units_available, low_stock_threshold, updated_at FROM blood_inventory")
        rows = cur.fetchall()
    order = {bg: idx for idx, bg in enumerate(BLOOD_GROUPS)}
    rows.sort(key=lambda r: order.get(r["blood_group"], 99))
    for r in rows:
        u = r["units_available"]
        r["stock_status"] = "Unavailable" if u == 0 else ("Low Stock" if u <= r["low_stock_threshold"] else "Available")
    filtered = [r for r in rows if r["blood_group"] == bg_filter] if bg_filter in BLOOD_GROUPS else rows
    return jsonify({
        "inventory": filtered,
        "all_groups": rows,
        "blood_bank_info": {
            "facility_name": "Bengaluru Regional Blood Bank",
            "address": "No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India",
            "city": "Bengaluru",
            "state": "Karnataka",
            "country": "India",
            "pin_code": "560027",
            "emergency_phone": "+91 90000 00108 (Sample Emergency Desk)",
            "donor_hours": "Monday–Saturday, 9:00 AM–5:00 PM IST (UTC+05:30)",
            "request_hours": "Monday–Sunday, 24 hours (administrative request submission only)",
            "hours": "Donor Registration: Mon–Sat, 9:00 AM–5:00 PM IST · Blood Request Assistance: Mon–Sun, 24 hours (administrative submission only)",
            "clinical_notice": "Inventory reflects verified whole-blood and red-cell units at Bengaluru Regional Blood Bank (Asia/Kolkata, IST). Final cross-matching is performed by licensed clinicians. Sample hospital references imply no official affiliation.",
        },
    })


@inventory_bp.get("/api/inventory")
@admin_required
def admin_inventory():
    with db_transaction() as (_, cur):
        cur.execute(
            """
            SELECT bi.*,
              (SELECT COALESCE(SUM(units_donated), 0) FROM donations d WHERE d.blood_group = bi.blood_group) AS total_donated_units,
              (SELECT COUNT(*) FROM donors dn WHERE dn.blood_group = bi.blood_group AND dn.medical_screening_status = 'eligible') AS eligible_donors_count
            FROM blood_inventory bi
            """
        )
        rows = cur.fetchall()
    order = {bg: idx for idx, bg in enumerate(BLOOD_GROUPS)}
    rows.sort(key=lambda r: order.get(r["blood_group"], 99))
    return jsonify({"inventory": rows})


@inventory_bp.get("/api/inventory/transactions")
@admin_required
def inventory_transactions():
    with db_transaction() as (_, cur):
        cur.execute(
            """
            SELECT t.*, COALESCE(u.full_name, 'System Seed') AS performed_by_name
            FROM inventory_transactions t
            LEFT JOIN users u ON u.id = t.performed_by
            ORDER BY t.id DESC
            LIMIT 100
            """
        )
        rows = cur.fetchall()
    return jsonify({"transactions": rows})


@inventory_bp.post("/api/donations")
@admin_required
def record_donation():
    data = request.get_json(silent=True) or {}
    donor_id = int(data.get("donor_id") or 0)
    units_donated = int(data.get("units_donated") or 0)
    donation_date = data.get("donation_date") or date.today().isoformat()
    verified_by = (data.get("screening_verified_by") or "").strip()
    hemoglobin = (data.get("hemoglobin_level") or "").strip()
    notes = (data.get("notes") or "").strip()

    if donor_id <= 0 or units_donated not in (1, 2) or len(verified_by) < 3:
        return jsonify({"error": "Valid eligible donor, units (1-2), and verifying clinician required."}), 400

    with db_transaction() as (_, cur):
        cur.execute("SELECT id, donor_code, full_name, blood_group, medical_screening_status FROM donors WHERE id = %s FOR UPDATE", (donor_id,))
        donor = cur.fetchone()
        if not donor:
            return jsonify({"error": "Donor not found."}), 404
        if donor["medical_screening_status"] != "eligible":
            return jsonify({"error": "Donor must hold Screened Eligible status before donating."}), 400

        code = f"DON-{secrets.randbelow(9000) + 1000}"
        cur.execute(
            """
            INSERT INTO donations (donation_code, donor_id, blood_group, units_donated, donation_date, screening_verified_by, hemoglobin_level, notes, recorded_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (code, donor["id"], donor["blood_group"], units_donated, donation_date, verified_by, hemoglobin, notes, g.user_id),
        )
        donation_id = cur.lastrowid

        cur.execute("UPDATE blood_inventory SET units_available = units_available + %s WHERE blood_group = %s", (units_donated, donor["blood_group"]))
        cur.execute("SELECT units_available FROM blood_inventory WHERE blood_group = %s", (donor["blood_group"],))
        bal = cur.fetchone()["units_available"]

        cur.execute(
            """
            INSERT INTO inventory_transactions (blood_group, transaction_type, units_delta, balance_after, reference_type, reference_id, reason, performed_by)
            VALUES (%s, 'DONATION_IN', %s, %s, 'donation', %s, %s, %s)
            """,
            (donor["blood_group"], units_donated, bal, donation_id, f"Validated donation {code}", g.user_id),
        )
    return jsonify({"donation_code": code, "balance_after": bal}), 201


@inventory_bp.post("/api/inventory/audit-adjustment")
@admin_required
def audit_adjustment():
    data = request.get_json(silent=True) or {}
    blood_group = data.get("blood_group")
    tx_type = data.get("transaction_type")
    units_delta = int(data.get("units_delta") or 0)
    reason = (data.get("reason") or "").strip()

    if blood_group not in BLOOD_GROUPS or tx_type not in ("AUDIT_ADJUSTMENT", "EXPIRED_REMOVAL"):
        return jsonify({"error": "Valid blood group and adjustment type required."}), 400
    if units_delta == 0 or abs(units_delta) > 50 or len(reason) < 10:
        return jsonify({"error": "Non-zero delta (-50..50) and audit reason (min 10 chars) required."}), 400
    if tx_type == "EXPIRED_REMOVAL" and units_delta > 0:
        return jsonify({"error": "Expired removal must reduce stock."}), 400

    with db_transaction() as (_, cur):
        cur.execute("SELECT units_available FROM blood_inventory WHERE blood_group = %s FOR UPDATE", (blood_group,))
        inv = cur.fetchone()
        next_bal = inv["units_available"] + units_delta
        if next_bal < 0:
            return jsonify({"error": "Insufficient stock for negative adjustment."}), 409

        cur.execute("UPDATE blood_inventory SET units_available = %s WHERE blood_group = %s", (next_bal, blood_group))
        cur.execute(
            """
            INSERT INTO inventory_transactions (blood_group, transaction_type, units_delta, balance_after, reference_type, reference_id, reason, performed_by)
            VALUES (%s, %s, %s, %s, 'audit', NULL, %s, %s)
            """,
            (blood_group, tx_type, units_delta, next_bal, reason, g.user_id),
        )
    return jsonify({"blood_group": blood_group, "units_available": next_bal})

