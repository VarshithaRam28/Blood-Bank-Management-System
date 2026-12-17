
import os
import secrets
from dotenv import load_dotenv

# Load environment variables from the project root .env file
load_dotenv()

class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
    FLASK_ENV = os.environ.get("FLASK_ENV", "production")
    MYSQL_HOST = os.environ.get("MYSQL_HOST", "localhost")
    MYSQL_PORT = int(os.environ.get("MYSQL_PORT", "3306"))
    MYSQL_DATABASE = os.environ.get("MYSQL_DATABASE", "blood_bank_db")
    MYSQL_USER = os.environ.get("MYSQL_USER", "blood_bank_user")
    MYSQL_PASSWORD = os.environ.get("MYSQL_PASSWORD", "")
    ADMIN_PASSCODE = os.environ.get("ADMIN_PASSCODE", "")

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = FLASK_ENV == "production"
