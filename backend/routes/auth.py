import hmac
import re
from flask import Blueprint, g, jsonify, request, session
from backend.auth_utils import (
    create_api_token,
    hash_password,
    login_required,
    normalize_indian_mobile,
    verify_password,
)
from backend.config import Config
from backend.db import db_transaction

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
BENGALURU_ADDR = "No. 15, Hosur Road, Wilson Garden, Bengaluru, Karnataka – 560027, India"


@auth_bp.get("/status")
def auth_status():
    with db_transaction() as (_, cur):
        cur.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'")
        row = cur.fetchone()
    return jsonify({
        "adminExists": row["cnt"] > 0,
        "adminPasscodeConfigured": bool(Config.ADMIN_PASSCODE.strip()),
    })


@auth_bp.post("/claim-admin")
def claim_admin():
    if Config.ADMIN_PASSCODE.strip():
        return jsonify({"error": "Admin passcode is configured via environment."}), 403

    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    raw_phone = (data.get("phone") or "").strip()
    phone = normalize_indian_mobile(raw_phone) if raw_phone else ""

    if len(full_name) < 2 or not EMAIL_RE.match(email) or len(password) < 8:
        return jsonify({"error": "Valid name, email, and password (min 8 chars) required."}), 400
    if raw_phone and not phone:
        return jsonify({"error": "Please enter a valid Indian mobile number (+91 XXXXX XXXXX)."}), 400

    with db_transaction() as (_, cur):
        cur.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' FOR UPDATE")
        if cur.fetchone()["cnt"] > 0:
            return jsonify({"error": "Administrator already exists."}), 409

        cur.execute("SELECT id FROM users WHERE email = %s", (email,))
        if cur.fetchone():
            return jsonify({"error": "Email already registered."}), 409

        cur.execute(
            """
            INSERT INTO users (full_name, email, password_hash, role, phone, address)
            VALUES (%s, %s, %s, 'admin', %s, %s)
            """,
            (full_name, email, hash_password(password), phone, BENGALURU_ADDR),
        )
        user_id = cur.lastrowid
        cur.execute("SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE id = %s", (user_id,))
        user = cur.fetchone()

    session["user_id"] = user["id"]
    session["role"] = user["role"]
    token = create_api_token(user["id"], user["role"])
    return jsonify({"token": token, "user": user}), 201


@auth_bp.post("/admin-passcode")
def admin_passcode_login():
    configured = Config.ADMIN_PASSCODE.strip()
    if not configured:
        return jsonify({"error": "Admin passcode mode not enabled."}), 400

    data = request.get_json(silent=True) or {}
    passcode = (data.get("passcode") or "").strip()
    if not hmac.compare_digest(passcode, configured):
        return jsonify({"error": "Invalid administrator passcode."}), 401

    with db_transaction() as (_, cur):
        cur.execute("SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE role = 'admin' LIMIT 1")
        user = cur.fetchone()
        if not user:
            return jsonify({"error": "No admin profile initialized in users table."}), 404

    session["user_id"] = user["id"]
    session["role"] = "admin"
    token = create_api_token(user["id"], "admin")
    return jsonify({"token": token, "user": user})


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    phone = normalize_indian_mobile(data.get("phone") or "")
    address = (data.get("address") or "").strip()

    if len(full_name) < 2 or not EMAIL_RE.match(email) or len(password) < 8 or not phone:
        return jsonify({"error": "Please provide valid name, email, Indian mobile (+91 XXXXX XXXXX), and password (min 8 chars)."}), 400

    with db_transaction() as (_, cur):
        cur.execute("SELECT id FROM users WHERE email = %s", (email,))
        if cur.fetchone():
            return jsonify({"error": "An account with this email already exists."}), 409

        cur.execute(
            """
            INSERT INTO users (full_name, email, password_hash, role, phone, address)
            VALUES (%s, %s, %s, 'user', %s, %s)
            """,
            (full_name, email, hash_password(password), phone, address),
        )
        user_id = cur.lastrowid
        cur.execute("SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE id = %s", (user_id,))
        user = cur.fetchone()

    session["user_id"] = user["id"]
    session["role"] = "user"
    token = create_api_token(user["id"], "user")
    return jsonify({"token": token, "user": user}), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not EMAIL_RE.match(email) or not password:
        return jsonify({"error": "Email and password are required."}), 400

    with db_transaction() as (_, cur):
        cur.execute("SELECT * FROM users WHERE email = %s", (email,))
        user = cur.fetchone()

    if not user or not verify_password(password, user["password_hash"]):
        return jsonify({"error": "Invalid email or password."}), 401

    session["user_id"] = user["id"]
    session["role"] = user["role"]
    user.pop("password_hash", None)
    token = create_api_token(user["id"], user["role"])
    return jsonify({"token": token, "user": user})


@auth_bp.post("/logout")
@login_required
def logout():
    session.clear()
    return jsonify({"message": "Signed out successfully."})


@auth_bp.get("/me")
@login_required
def me():
    with db_transaction() as (_, cur):
        cur.execute(
            "SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE id = %s",
            (g.user_id,),
        )
        user = cur.fetchone()
    return jsonify({"user": user})


@auth_bp.put("/profile")
@login_required
def update_profile():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    raw_phone = (data.get("phone") or "").strip()
    phone = normalize_indian_mobile(raw_phone) if raw_phone else ""
    address = (data.get("address") or "").strip()
    if len(full_name) < 2:
        return jsonify({"error": "Full name must be at least 2 characters."}), 400
    if raw_phone and not phone:
        return jsonify({"error": "Please enter a valid Indian mobile number (+91 XXXXX XXXXX)."}), 400

    with db_transaction() as (_, cur):
        cur.execute(
            "UPDATE users SET full_name = %s, phone = %s, address = %s WHERE id = %s",
            (full_name, phone, address, g.user_id),
        )
        cur.execute(
            "SELECT id, full_name, email, role, phone, address, created_at FROM users WHERE id = %s",
            (g.user_id,),
        )
        user = cur.fetchone()
    return jsonify({"user": user})


@auth_bp.put("/password")
@login_required
def update_password():
    data = request.get_json(silent=True) or {}
    current_pw = data.get("current_password") or ""
    new_pw = data.get("new_password") or ""
    if not current_pw or len(new_pw) < 8:
        return jsonify({"error": "Current password and new password (min 8 chars) required."}), 400

    with db_transaction() as (_, cur):
        cur.execute("SELECT password_hash FROM users WHERE id = %s", (g.user_id,))
        row = cur.fetchone()
        if not row or not verify_password(current_pw, row["password_hash"]):
            return jsonify({"error": "Current password is incorrect."}), 401
        cur.execute("UPDATE users SET password_hash = %s WHERE id = %s", (hash_password(new_pw), g.user_id))
    return jsonify({"message": "Password updated successfully."})
