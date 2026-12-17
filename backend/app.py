import io
import os
import zipfile
from pathlib import Path
from dotenv import load_dotenv
from flask import Flask, g, jsonify, send_file, send_from_directory

from backend.auth_utils import admin_required, login_required
from backend.config import Config
from backend.db import db_transaction
from backend.routes.auth import auth_bp
from backend.routes.donors import donors_bp
from backend.routes.inventory import inventory_bp
from backend.routes.reports import reports_bp
from backend.routes.requests import requests_bp

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / "dist"
FRONTEND_DIR = BASE_DIR / "frontend"


def create_app():
    static_dir = DIST_DIR if DIST_DIR.exists() else FRONTEND_DIR
    app = Flask(__name__, static_folder=str(static_dir), static_url_path="")
    app.config.from_object(Config)

    app.register_blueprint(auth_bp)
    app.register_blueprint(donors_bp)
    app.register_blueprint(inventory_bp)
    app.register_blueprint(requests_bp)
    app.register_blueprint(reports_bp)

    @app.get("/api/health")
    def health():
        try:
            with db_transaction() as (_, cur):
                cur.execute("SELECT 1 AS ok")
                row = cur.fetchone()
            return jsonify({"status": "ok", "database": "connected" if row and row["ok"] == 1 else "error"})
        except Exception:
            return jsonify({"status": "degraded", "database": "unavailable"}), 503

    @app.get("/api/dashboard/admin")
    @admin_required
    def admin_dashboard():
        with db_transaction() as (_, cur):
            cur.execute(
                """
                SELECT
                  COUNT(*) AS totalDonors,
                  SUM(CASE WHEN medical_screening_status='eligible' THEN 1 ELSE 0 END) AS eligibleDonors,
                  SUM(CASE WHEN medical_screening_status='pending_screening' THEN 1 ELSE 0 END) AS pendingScreeningDonors,
                  SUM(CASE WHEN medical_screening_status='deferred' THEN 1 ELSE 0 END) AS deferredDonors
                FROM donors
                """
            )
            donor_stats = cur.fetchone()
            cur.execute("SELECT COALESCE(SUM(units_available), 0) AS totalUnits FROM blood_inventory")
            inv_sum = cur.fetchone()
            cur.execute(
                """
                SELECT
                  COUNT(*) AS totalRequests,
                  SUM(CASE WHEN status='Pending' THEN 1 ELSE 0 END) AS pendingRequests,
                  SUM(CASE WHEN status='Approved' THEN 1 ELSE 0 END) AS approvedRequests,
                  SUM(CASE WHEN status='Completed' THEN 1 ELSE 0 END) AS completedRequests,
                  SUM(CASE WHEN status='Rejected' THEN 1 ELSE 0 END) AS rejectedRequests
                FROM blood_requests
                """
            )
            req_stats = cur.fetchone()
            cur.execute("SELECT blood_group, units_available, low_stock_threshold, updated_at FROM blood_inventory")
            inventory = cur.fetchall()
            cur.execute("SELECT * FROM blood_requests ORDER BY id DESC LIMIT 6")
            recent_requests = cur.fetchall()
            cur.execute("SELECT * FROM donors ORDER BY id DESC LIMIT 6")
            recent_donors = cur.fetchall()

        return jsonify({
            "summary": {
                **(donor_stats or {}),
                "totalAvailableUnits": (inv_sum or {}).get("totalUnits", 0),
                **(req_stats or {}),
            },
            "inventory": inventory,
            "recentRequests": recent_requests,
            "recentDonors": recent_donors,
        })

    @app.get("/api/dashboard/user")
    @login_required
    def user_dashboard():
        with db_transaction() as (_, cur):
            cur.execute(
                """
                SELECT
                  COUNT(*) AS totalRequests,
                  SUM(CASE WHEN status='Pending' THEN 1 ELSE 0 END) AS pendingRequests,
                  SUM(CASE WHEN status='Approved' THEN 1 ELSE 0 END) AS approvedRequests,
                  SUM(CASE WHEN status='Completed' THEN 1 ELSE 0 END) AS completedRequests,
                  SUM(CASE WHEN status='Rejected' THEN 1 ELSE 0 END) AS rejectedRequests
                FROM blood_requests
                WHERE user_id = %s
                """,
                (g.user_id,),
            )
            summary = cur.fetchone()
            cur.execute("SELECT * FROM blood_requests WHERE user_id = %s ORDER BY id DESC LIMIT 10", (g.user_id,))
            reqs = cur.fetchall()
            cur.execute("SELECT blood_group, units_available, low_stock_threshold, updated_at FROM blood_inventory")
            inv = cur.fetchall()
        return jsonify({"summary": summary, "recentRequests": reqs, "inventory": inv})

    @app.get("/api/project/manifest")
    def project_manifest():
        excluded_dirs = {"node_modules", "dist", ".git", ".aistudio", "__pycache__", ".pytest_cache", ".venv", "venv"}
        excluded_files = {".DS_Store", "Thumbs.db", "bun.lock"}
        files = []
        root = BASE_DIR.resolve()
        for current, dirs, filenames in os.walk(root, followlinks=False):
            dirs[:] = sorted(d for d in dirs if d not in excluded_dirs and not (Path(current) / d).is_symlink())
            for name in sorted(filenames):
                if name in excluded_files:
                    continue
                if name == ".env" or (name.startswith(".env.") and name != ".env.example"):
                    continue
                if name.endswith((".db", ".db-shm", ".db-wal", ".sqlite", ".sqlite3", ".zip", ".pyc")):
                    continue
                full_path = (Path(current) / name).resolve()
                if not str(full_path).startswith(str(root) + os.sep):
                    continue
                rel = full_path.relative_to(root).as_posix()
                files.append({"path": rel, "size": full_path.stat().st_size})
        return jsonify({
            "projectName": "Bengaluru Regional Blood Bank Management System",
            "archiveFilename": "bengaluru-blood-bank-source.zip",
            "totalFiles": len(files),
            "totalBytes": sum(item["size"] for item in files),
            "files": files,
        })

    @app.get("/api/project/download-zip")
    def project_download_zip():
        excluded_dirs = {"node_modules", "dist", ".git", ".aistudio", "__pycache__", ".pytest_cache", ".venv", "venv"}
        excluded_files = {".DS_Store", "Thumbs.db", "bun.lock"}
        root = BASE_DIR.resolve()
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for current, dirs, filenames in os.walk(root, followlinks=False):
                dirs[:] = sorted(d for d in dirs if d not in excluded_dirs and not (Path(current) / d).is_symlink())
                for name in sorted(filenames):
                    if name in excluded_files:
                        continue
                    if name == ".env" or (name.startswith(".env.") and name != ".env.example"):
                        continue
                    if name.endswith((".db", ".db-shm", ".db-wal", ".sqlite", ".sqlite3", ".zip", ".pyc")):
                        continue
                    full_path = (Path(current) / name).resolve()
                    if not str(full_path).startswith(str(root) + os.sep):
                        continue
                    rel = full_path.relative_to(root).as_posix()
                    zf.write(full_path, arcname=f"bengaluru-blood-bank-management-system/{rel}")
        buf.seek(0)
        return send_file(
            buf,
            mimetype="application/zip",
            as_attachment=True,
            download_name="bengaluru-blood-bank-source.zip",
        )

    @app.get("/")
    def serve_index():
        return send_from_directory(str(static_dir), "index.html")

    @app.errorhandler(404)
    def fallback(_e):
        if os.path.exists(static_dir / "index.html"):
            return send_from_directory(str(static_dir), "index.html")
        return jsonify({"error": "Not found"}), 404

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=Config.FLASK_ENV == "development")
