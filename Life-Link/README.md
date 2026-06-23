# LifeLink — Community Blood & Emergency Donor Network

LifeLink is a complete web application designed to connect blood donors with patients and healthcare providers in real-time. The platform aims to make blood donation accessible, fast, and organized, especially during critical emergencies. It features both Node.js (Express) and Python (Flask) backends, offering options for flexible deployment, along with a background python data processor that manages system maintenance, audits, and analytics reporting.

---

## 🚀 Key Features

* **Instant Donor Search**: Filter available donors by blood group, city, and status.
* **Easy Registration**: Quick registration forms for new donors with availability toggles.
* **Emergency Alert System**: Create and broadcast urgent blood request alerts across the network.
* **Interactive Dashboard**: Track donor counts, active requests, and regional distribution.
* **System Analytics**: Visual representation of blood inventory levels, donation trends, and user testimonials.
* **Admin Control Panel**: Interface for administrators to oversee users, alerts, and system telemetry.
* **Background Data Processor**: Automated script to clean stale database records, resolve old alerts, flag inactive donors, and write scheduled analytics.

---

## 📂 Project Structure

```text
├── css/                     # Styling resources (CSS)
├── js/                      # Frontend JavaScript files (app.js, etc.)
├── index.html               # Homepage / main landing page
├── about.html               # About LifeLink page
├── services.html            # Services & features description
├── find-donor.html          # Donor search portal
├── register.html            # Donor registration form
├── dashboard.html           # User metrics and status dashboard
├── analytics.html           # System distribution and status charts
├── testimonials.html        # Community reviews & testimonials
├── admin.html               # Administration portal
├── server.js                # Node.js backend (Express & SQLite3 API)
├── db.js                    # Node.js database wrapper (SQLite & JSON fallback)
├── app.py                   # Python backend (Flask API)
├── database.py              # Python database helper class
├── processor.py             # Background worker script (Python)
├── requirements.txt         # Python dependencies
├── package.json             # Node.js dependencies & scripts
├── lifelink.json            # Fallback JSON database file
└── lifelink_python.db       # SQLite database file for the Python backend
```

---

## 🛠️ Tech Stack

### Frontend
* **Core**: HTML5, Vanilla JavaScript
* **Styling**: Custom CSS (Vanilla)

### Backends (Two Alternatives)
1. **Node.js (Recommended default)**
   * Express framework
   * SQLite3 database (runs `lifelink.db` in SQLite3, with auto-fallback to `lifelink.json` if SQLite3 is missing)
2. **Python**
   * Flask framework
   * Flask-CORS for cross-origin requests
   * SQLite3 database wrapper (`database.py`)

### Background Processing
* **Python Worker Process**: Periodically runs data integrity checks, auto-resolves outdated alerts (TTL: 72h), flags inactive donors (180+ days since last donation), and compiles analytics reports.

---

## ⚙️ Setup & Installation

### Option 1: Running the Node.js Server

1. **Prerequisites**: Ensure [Node.js](https://nodejs.org/) is installed.
2. **Install Dependencies**:
   ```bash
   npm install
   ```
3. **Start Server**:
   ```bash
   npm run dev
   ```
   * The server runs on `http://localhost:3000` by default.
   * If `sqlite3` npm package fails to load/install, the server gracefully falls back to using the JSON-based database (`lifelink.json`).

---

### Option 2: Running the Python/Flask Server & Background Worker

1. **Prerequisites**: Ensure Python 3.10+ is installed.
2. **Install Dependencies**:
   ```bash
   pip install -r requirements.txt
   ```
3. **Start Flask REST API**:
   ```bash
   python app.py
   ```
   * The REST API server runs on `http://localhost:5000` by default.
4. **Start Background Worker**:
   ```bash
   python processor.py
   ```
   * Runs as a continuous background task to process database audits and resolve stale alerts.
   * Run once and exit using:
     ```bash
     python processor.py --once
     ```

---

## 🌐 API Reference (Flask Backend)

All routes are prefixed with `/api`. Here is a quick reference of the Flask API endpoints:

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check endpoint |
| `GET` | `/api/stats` | Retrieve site-wide stats (donors, cities, active alerts) |
| `GET` | `/api/donors` | Fetch list of donors (can filter by `blood_group`, `city`, `availability`) |
| `POST` | `/api/donors` | Register a new donor |
| `GET` | `/api/donors/<id>` | View details of a specific donor |
| `DELETE` | `/api/donors/<id>` | Remove a donor |
| `POST` | `/api/donors/<id>/toggle-availability` | Enable/disable donor availability status |
| `GET` | `/api/alerts` | Get list of active emergency alerts |
| `POST` | `/api/alerts` | Create a new emergency alert |
| `POST` | `/api/alerts/<id>/resolve` | Resolve an emergency alert |
| `GET` | `/api/analytics` | Fetch donor distribution data for graphs |
| `GET` | `/api/export/donors` | Export donor records to CSV format |
