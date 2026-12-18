# Blood Bank Management System

A full-stack healthcare web application and DevOps mini-project designed to manage blood donors, blood inventory, hospital blood requests, blood group availability, and operational analytics.

The project demonstrates application development, database management, version control, CI/CD automation, containerization, and cloud deployment configuration.

## 1. Project Features

- User registration and authentication
- Admin and user dashboards
- Donor registration and management
- Blood group availability search
- Blood inventory tracking
- Blood request submission and management
- Donation records and inventory transactions
- Reports and analytics
- Role-based access control
- Responsive React user interface

*Note: This is an academic prototype. Real-world donor eligibility and blood transfusion decisions require qualified medical review.*

## 2. Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, TypeScript, Tailwind CSS |
| Backend | Python, Flask, Gunicorn |
| Database | MySQL 8.0 |
| Preview runtime | Node.js, Express, SQLite |
| Version control | Git, GitHub |
| CI/CD | GitHub Actions |
| Containerization | Docker, Docker Compose |
| Deployment configuration | Render |

## 3. Project Folder Structure

```text
.
├── backend/
│   ├── app.py
│   ├── auth_utils.py
│   ├── config.py
│   ├── db.py
│   ├── requirements.txt
│   ├── routes/
│   │   ├── auth.py
│   │   ├── donors.py
│   │   ├── inventory.py
│   │   ├── requests.py
│   │   └── reports.py
│   └── tests/
│       └── test_app.py
├── database/
│   ├── schema.sql
│   └── seed.sql
├── frontend/
├── src/
│   ├── components/
│   ├── pages/
│   ├── assets/
│   ├── utils/
│   ├── api.ts
│   ├── App.tsx
│   └── types.ts
├── server/
├── server.ts
├── .github/
│   └── workflows/
│       └── ci-cd.yml
├── Dockerfile
├── docker-compose.yml
├── render.yaml
├── .env.example
├── package.json
└── README.md
```

## 4. Database Setup (MySQL)

The project uses MySQL 8.0 with six relational tables, including users, donors, blood inventory, donations, blood requests, and inventory transactions.

To initialize the database locally:

```bash
mysql -u root -p < database/schema.sql
```

Optional sample data for development:

```bash
mysql -u root -p < database/seed.sql
```

Configure your database credentials in the root `.env` file using `.env.example` as a reference.

Never commit `.env` or expose database credentials in GitHub.

## 5. Running the Application

The project supports two execution modes.

### A. Node.js Preview Mode

This mode uses Express and SQLite.

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

### B. Flask + MySQL Mode

Create a Python virtual environment:

**Windows PowerShell:**

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
```

Install backend dependencies:

```powershell
pip install -r backend/requirements.txt
```

Install frontend dependencies and build the React application:

```powershell
npm install
npm run build
```

Configure `.env` with the required MySQL and Flask environment variables.

Start Flask:

```powershell
python -m backend.app
```

Open:

```text
http://localhost:5000
```

Run backend tests:

```powershell
pytest -v backend/tests
```

## 6. Docker and Docker Compose

Docker Compose runs the Flask application and MySQL database in separate containers.

Configure the required environment variables in `.env`:

```env
MYSQL_ROOT_PASSWORD=your_root_password
MYSQL_DATABASE=blood_bank_db
MYSQL_USER=blood_bank_user
MYSQL_PASSWORD=your_database_password
SECRET_KEY=your_long_random_secret
FLASK_ENV=production
```

Build and start the containers:

```powershell
docker compose up --build -d
```

Check running containers:

```powershell
docker compose ps
```

Access the application:

```text
http://localhost:5000
```

Stop the containers:

```powershell
docker compose down
```

The MySQL data is persisted using a Docker volume.

## 7. Git and GitHub

The project source code is maintained using Git and hosted on GitHub.

Repository:

[Blood Bank Management System](https://github.com/VarshithaRam28/Blood-Bank-Management-System)

To commit future changes:

```bash
git add .
git commit -m "Update project"
git push origin main
```

## 8. CI/CD Pipeline Using GitHub Actions

The CI/CD workflow is configured in:

```text
.github/workflows/ci-cd.yml
```

The workflow automates the following tasks:

1. Installs Python dependencies.
2. Runs backend tests using pytest.
3. Installs Node.js dependencies.
4. Performs TypeScript checks using `npm run lint`.
5. Builds the React frontend using `npm run build`.
6. Builds the Docker image.
7. Supports triggering Render deployment through a configured deployment hook.

The workflow runs automatically when the configured GitHub events occur.

A successful GitHub Actions run confirms that the configured pipeline checks have passed.

## 9. Deployment on Render

The project includes a `render.yaml` Blueprint configuration.

Deployment steps:

1. Create an external hosted MySQL database.
2. Execute `database/schema.sql` against that database.
3. Open the Render Dashboard.
4. Select **New + → Blueprint**.
5. Connect the GitHub repository.
6. Allow Render to read the `render.yaml` configuration.
7. Configure the required MySQL environment variables:
   - `MYSQL_HOST`
   - `MYSQL_PORT`
   - `MYSQL_DATABASE`
   - `MYSQL_USER`
   - `MYSQL_PASSWORD`
8. Deploy the application and verify the health-check endpoint.

The `SECRET_KEY` is configured for automatic generation through the Render Blueprint.

A successful deployment should make the application accessible through its Render URL.

**Note:** The Render web service and external MySQL database are separate services. Database hosting and connectivity must be configured independently.

## 10. Conclusion

The Blood Bank Management System demonstrates how full-stack application development can be integrated with DevOps practices.

By combining React, Flask, MySQL, GitHub Actions, Docker, and Render deployment configuration, the project demonstrates source code management, automated testing, containerization, and deployment workflows.