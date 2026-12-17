from flask import Blueprint, jsonify
from backend.auth_utils import admin_required
from backend.db import db_transaction

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


@reports_bp.get("/analytics")
@admin_required
def analytics():
    with db_transaction() as (_, cur):
        cur.execute(
            """
            SELECT
              COUNT(*) AS total,
              SUM(CASE WHEN medical_screening_status = 'eligible' THEN 1 ELSE 0 END) AS eligible,
              SUM(CASE WHEN medical_screening_status = 'pending_screening' THEN 1 ELSE 0 END) AS pending_screening,
              SUM(CASE WHEN medical_screening_status = 'deferred' THEN 1 ELSE 0 END) AS deferred
            FROM donors
            """
        )
        donor_overview = cur.fetchone()

        cur.execute("SELECT blood_group, COUNT(*) AS donors_count FROM donors GROUP BY blood_group")
        donor_dist = cur.fetchall()

        cur.execute("SELECT blood_group, units_available, low_stock_threshold FROM blood_inventory")
        inventory = cur.fetchall()

        cur.execute(
            """
            SELECT DATE_FORMAT(donation_date, '%Y-%m') AS month,
              COUNT(*) AS donation_sessions,
              COALESCE(SUM(units_donated), 0) AS units_collected
            FROM donations
            GROUP BY DATE_FORMAT(donation_date, '%Y-%m')
            ORDER BY month ASC
            """
        )
        monthly_donations = cur.fetchall()

        cur.execute(
            """
            SELECT
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
              SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved,
              SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected,
              SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
            FROM blood_requests
            """
        )
        request_stats = cur.fetchone()

    return jsonify({
        "donorOverview": donor_overview,
        "bloodGroupDistribution": donor_dist,
        "availableInventory": inventory,
        "monthlyDonations": monthly_donations,
        "requestStats": request_stats,
    })
