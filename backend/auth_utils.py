from functools import wraps
import re
from flask import current_app, g, jsonify, request, session
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash

BLOOD_GROUPS = ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")
TOKEN_MAX_AGE_SECONDS = 86400
INDIAN_MOBILE_RE = re.compile(r"^[6-9]\d{9}$")


def normalize_indian_mobile(val: str | None) -> str | None:
    if not isinstance(val, str):
        return None
    cleaned = val.strip().replace(" ", "").replace("-", "")
    if cleaned.startswith("+91"):
        digits = cleaned[3:]
    elif cleaned.startswith("91") and len(cleaned) == 12:
        digits = cleaned[2:]
    elif len(cleaned) == 10:
        digits = cleaned
    else:
        return None
    if not INDIAN_MOBILE_RE.match(digits):
        return None
    return f"+91 {digits[:5]} {digits[5:]}"


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="scrypt")


def verify_password(password: str, stored_hash: str) -> bool:
    return check_password_hash(stored_hash, password)


def create_api_token(user_id: int, role: str) -> str:
    serializer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="bbms-auth")
    return serializer.dumps({"uid": user_id, "role": role})


def _resolve_auth():
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        if token:
            serializer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="bbms-auth")
            try:
                payload = serializer.loads(token, max_age=TOKEN_MAX_AGE_SECONDS)
                return payload.get("uid"), payload.get("role")
            except (BadSignature, SignatureExpired):
                return None, None
    if "user_id" in session:
        return session.get("user_id"), session.get("role")
    return None, None


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        uid, role = _resolve_auth()
        if not uid:
            return jsonify({"error": "Authentication required."}), 401
        g.user_id = uid
        g.role = role
        return fn(*args, **kwargs)
    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        uid, role = _resolve_auth()
        if not uid:
            return jsonify({"error": "Authentication required."}), 401
        if role != "admin":
            return jsonify({"error": "Administrator privileges required."}), 403
        g.user_id = uid
        g.role = role
        return fn(*args, **kwargs)
    return wrapper
