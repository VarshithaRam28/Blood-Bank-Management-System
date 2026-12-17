# Blood Bank Management System

A full-stack healthcare web application and DevOps mini-project for managing medically screened blood donors, audited blood inventory, hospital blood requests, availability search, and operational analytics.

---

## 1. Project Folder Structure

```text
.
├── backend/                     # Python Flask + MySQL REST API & tests
│   ├── app.py                   # Flask application factory & dashboard routes
│   ├── auth_utils.py            # Scrypt password hashing, Bearer tokens, RBAC decorators
│   ├── config.py                # Environment-based MySQL & Flask configuration
│   ├── db.py                    # MySQL connection pool & atomic transaction helper
│   ├── requirements.txt         # Python dependencies (Flask, Gunicorn, mysql-connector-python, pytest)
│   ├── routes/
│   │   ├── auth.py              # Registration, login, first-run admin setup, profile, password
│   │   ├── donors.py            # Donor CRUD, search/filter, medical screening separation
│   │   ├── inventory.py         # Inventory tracking, validated donations, audit ledger
│   │   ├── requests.py          # Blood request submission & transaction-safe approval
│   │   └── reports.py           # Live analytics & monthly donation reporting
│   └── tests/
│       └── test_app.py          # Pytest unit & RBAC security tests
├── database/                    # MySQL 8.0 DDL & development seed data
│   ├── schema.sql               # 6 normalized tables with FKs, constraints, and indexes
│   └── seed.sql                 # Optional sample donors, inventory, and pending requests
├── frontend/                    # Lightweight standalone HTML/CSS/JS fallback client
├── src/                         # Full 11-page responsive React + TypeScript + Tailwind UI
├── server/ & server.ts          # Node.js Express + SQLite runtime for instant local/cloud preview
├── .github/workflows/ci-cd.yml  # GitHub Actions CI/CD (test, frontend build, Docker build, Render hook)
├── Dockerfile                   # Multi-stage production container (UI build + Gunicorn Flask)
├── docker-compose.yml           # Orchestrates Flask web service + MySQL 8.0 container
├── render.yaml                  # Render blueprint deployment config
└── .env.example                 # Environment variable template
```

> **Note on Preview vs. Production Stack:** In this preview environment (which runs Node.js on port 3000 without a MySQL daemon), the live preview runs via `server.ts` backed by Node's built-in SQLite (`blood_bank_local.db`) using the exact same 6-table relational schema and API contract. For MySQL + Python Flask execution locally, in Docker, or on Render, use the `backend/`, `database/`, and `Dockerfile` configuration below.

---

## 2. Database Setup (MySQL)

1. Start MySQL 8.0 locally (or use Docker Compose in Section 4).
2. Create the database, tables, and initial 8 blood groups (`A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`):
   ```bash
   mysql -u root -p < database/schema.sql
   ```
3. *(Optional, development/testing only)* Load sample donors, stock balances, and pending hospital requests:
   ```bash
   mysql -u root -p < database/seed.sql
   ```
4. Create a dedicated MySQL user and update your `.env` file (copied from `.env.example`):
   ```sql
   CREATE USER 'blood_bank_user'@'localhost' IDENTIFIED BY 'your_strong_password';
   GRANT ALL PRIVILEGES ON blood_bank_db.* TO 'blood_bank_user'@'localhost';
   FLUSH PRIVILEGES;
   ```

---

## 3. Running the Flask Application Locally

1. Create and activate a Python virtual environment:
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate   # Windows: .venv\Scripts\activate
   ```
2. Install Python dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```
3. Build the frontend bundle so Flask serves all 11 pages:
   ```bash
   npm install
   npm run build
   ```
4. Configure `.env` from `.env.example` with your MySQL credentials (`MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`, `SECRET_KEY`).
5. Start the Flask server:
   ```bash
   python -m backend.app
   ```
   Open `http://localhost:5000`.
6. Run the automated Flask test suite:
   ```bash
   pytest -v backend/tests
   ```

---

## 4. Running with Docker & Docker Compose

1. Create a `.env` file in the repository root:
   ```env
   MYSQL_ROOT_PASSWORD=replace_with_root_password
   MYSQL_DATABASE=blood_bank_db
   MYSQL_USER=blood_bank_user
   MYSQL_PASSWORD=replace_with_db_password
   SECRET_KEY=replace_with_long_random_hex_secret
   FLASK_ENV=production
   ```
2. Build and start both the MySQL 8.0 database and Flask Gunicorn containers:
   ```bash
   docker compose up --build -d
   ```
3. Docker automatically initializes `database/schema.sql` on first startup and waits for MySQL healthcheck before launching the Flask app on `http://localhost:5000`.
4. To load optional development sample data inside the running MySQL container:
   ```bash
   docker exec -i blood_bank_mysql mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" blood_bank_db < database/seed.sql
   ```

---

## 5. Pushing to GitHub

1. Initialize Git (if not already initialized) and verify `.env` is ignored:
   ```bash
   git init
   git status
   ```
2. Commit your project and push to a new GitHub repository:
   ```bash
   git add .
   git commit -m "Initial Blood Bank Management System with Flask, MySQL, Docker, and CI/CD"
   git branch -M main
   git remote add origin https://github.com/<your-username>/blood-bank-management-system.git
   git push -u origin main
   ```

---

## 6. Configuring the CI/CD Pipeline (GitHub Actions)

The workflow file `.github/workflows/ci-cd.yml` runs automatically on every push and pull request to `main`:
1. Installs Python 3.11 and dependencies from `backend/requirements.txt`.
2. Runs `pytest -v backend/tests` to verify password hashing and RBAC protection.
3. Installs Node dependencies and verifies `npm run lint` and `npm run build`.
4. Builds the production `Dockerfile` image.
5. Triggers a Render deployment automatically if you add `RENDER_DEPLOY_HOOK_URL` under **GitHub Repository Settings → Secrets and variables → Actions**.

---

## 7. Deploying on Render

1. Provision a hosted MySQL database (e.g., Aiven, Railway, PlanetScale/RDS, or Render-compatible managed MySQL) and run `database/schema.sql`.
2. In the Render dashboard, click **New + → Blueprint** (or **Web Service**), connect your GitHub repository, and select **Docker** runtime (`render.yaml` is preconfigured).
3. Configure the required environment variables in Render's **Environment** tab:
   - `FLASK_ENV=production`
   - `SECRET_KEY` (auto-generated via `render.yaml`)
   - `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`
4. Render will build the Dockerfile, verify `/api/health`, and deploy the live service.
5. On first visit to `/login`, use the **Initial Administrator Setup** form to create your primary Admin account (or configure `ADMIN_PASSCODE` in environment variables).
