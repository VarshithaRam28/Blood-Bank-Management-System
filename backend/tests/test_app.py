import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from backend.auth_utils import BLOOD_GROUPS, hash_password, normalize_indian_mobile, verify_password
from backend.app import create_app


def test_indian_mobile_validation():
    assert normalize_indian_mobile("+91 90000 12345") == "+91 90000 12345"
    assert normalize_indian_mobile("9845012345") == "+91 98450 12345"
    assert normalize_indian_mobile("+1-555-0100") is None
    assert normalize_indian_mobile("1234567890") is None


def test_password_hashing():
    hashed = hash_password("ClinicalSafePass123!")
    assert hashed != "ClinicalSafePass123!"
    assert verify_password("ClinicalSafePass123!", hashed) is True
    assert verify_password("WrongPass!", hashed) is False


def test_blood_groups_constant():
    assert len(BLOOD_GROUPS) == 8
    assert "O-" in BLOOD_GROUPS
    assert "AB+" in BLOOD_GROUPS


def test_rbac_blocks_unauthenticated_requests():
    app = create_app()
    client = app.test_client()

    res_donors = client.get("/api/donors")
    assert res_donors.status_code == 401

    res_admin_dash = client.get("/api/dashboard/admin")
    assert res_admin_dash.status_code == 401

    res_requests = client.get("/api/requests")
    assert res_requests.status_code == 401


def test_rbac_blocks_standard_user_from_admin_endpoints():
    app = create_app()
    client = app.test_client()

    with client.session_transaction() as sess:
        sess["user_id"] = 42
        sess["role"] = "user"

    res_donors = client.get("/api/donors")
    assert res_donors.status_code == 403

    res_reports = client.get("/api/reports/analytics")
    assert res_reports.status_code == 403
