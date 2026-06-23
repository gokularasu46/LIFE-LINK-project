"""
LifeLink - Python Database Layer
Handles SQLite schema, seeding, and all query helpers.
"""

import sys
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import sqlite3
from typing import Optional, List, Dict, Any
import json
import os
from datetime import datetime
from pathlib import Path

DB_PATH = Path(__file__).parent / "lifelink_python.db"


# ─────────────────────────────────────────────────────────────────────────────
# Connection helper
# ─────────────────────────────────────────────────────────────────────────────

def get_conn():
    """Return a new SQLite connection with row_factory set to dict-like rows."""
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row          # rows behave like dicts
    conn.execute("PRAGMA journal_mode=WAL") # better concurrent read perf
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


# ─────────────────────────────────────────────────────────────────────────────
# Schema & Seed
# ─────────────────────────────────────────────────────────────────────────────

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS donors (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    fullname           TEXT    NOT NULL,
    age                INTEGER NOT NULL,
    blood_group        TEXT    NOT NULL,
    city               TEXT    NOT NULL,
    phone              TEXT    NOT NULL,
    email              TEXT    NOT NULL,
    last_donation_date TEXT,
    availability       INTEGER NOT NULL DEFAULT 1,
    registered_at      TEXT    DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS emergency_alerts (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_name   TEXT    NOT NULL,
    blood_group    TEXT    NOT NULL,
    hospital       TEXT    NOT NULL,
    city           TEXT    NOT NULL,
    phone          TEXT    NOT NULL,
    required_units INTEGER DEFAULT 1,
    status         TEXT    DEFAULT 'Active',
    created_at     TEXT    DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS contact_messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    email      TEXT NOT NULL,
    subject    TEXT NOT NULL,
    message    TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS donor_requests (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    donor_id         INTEGER NOT NULL,
    requester_name   TEXT    NOT NULL,
    requester_phone  TEXT    NOT NULL,
    message          TEXT    NOT NULL,
    status           TEXT    DEFAULT 'Pending',
    created_at       TEXT    DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (donor_id) REFERENCES donors(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS testimonials (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    city       TEXT    NOT NULL,
    blood_group TEXT,
    message    TEXT    NOT NULL,
    rating     INTEGER DEFAULT 5,
    approved   INTEGER DEFAULT 1,
    created_at TEXT    DEFAULT (datetime('now','localtime'))
);
"""

SEED_DONORS = [
    ("Rahul Kumar",  28, "O+",  "Mumbai",    "+91 98765 43210", "rahul.kumar@example.com",   "2026-01-15", 1),
    ("Priya Sharma", 24, "A+",  "Delhi",     "+91 98765 43211", "priya.sharma@example.com",  "2025-12-28", 1),
    ("Ananya Menon", 29, "B+",  "Bangalore", "+91 98765 43212", "ananya.menon@example.com",  "2026-02-03", 1),
    ("Vikram Joshi", 35, "AB-", "Chennai",   "+91 98765 43213", "vikram.joshi@example.com",  "2025-11-10", 1),
    ("Sneha Reddy",  31, "O-",  "Hyderabad", "+91 98765 43214", "sneha.reddy@example.com",   "2026-01-22", 1),
    ("Deepak Patel", 27, "A-",  "Ahmedabad", "+91 98765 43215", "deepak.patel@example.com",  "2025-10-05", 0),
    ("Kavita Mehta", 33, "B-",  "Pune",      "+91 98765 43216", "kavita.mehta@example.com",  "2026-02-10", 1),
    ("Arun Ghosh",   40, "AB+", "Kolkata",   "+91 98765 43217", "arun.ghosh@example.com",    "2025-12-01", 1),
    ("Neha Thomas",  26, "O+",  "Mumbai",    "+91 98765 43218", "neha.thomas@example.com",   "2026-01-30", 1),
]

SEED_ALERTS = [
    ("Rajesh Nair", "O-",  "Lilavati Hospital", "Mumbai", "+91 91234 56789", 3),
    ("Sunita Rao",  "AB-", "Apollo Hospital",    "Delhi",  "+91 92234 56789", 2),
]

SEED_MESSAGES = [
    ("Amit Roy", "amit@example.com", "Volunteer Enquiry",
     "Hello, I want to volunteer in Kolkata blood drives. Please let me know how I can help."),
]

SEED_TESTIMONIALS = [
    ("Priya Sharma",  "Mumbai",    "A+",  "LifeLink helped me find a donor for my father within hours during a critical surgery.", 5),
    ("Rahul Kumar",   "Delhi",     "O+",  "I've donated 5 times through this platform. Simple, fast, and incredibly rewarding.", 5),
    ("Ananya Menon",  "Bangalore", "B+",  "The emergency hotline saved my sister's life. Forever grateful to this community.", 5),
    ("Kiran Desai",   "Pune",      "AB+", "As a doctor, I recommend LifeLink to all my patients who need emergency blood.", 5),
    ("Sunita Rao",    "Hyderabad", "A-",  "Found a rare AB- donor in 20 minutes! Truly a lifesaving service.", 5),
    ("Mohan Pillai",  "Chennai",   "B-",  "Registered in 3 minutes and got my first request within a week. Great platform!", 4),
]


def init_db():
    """Create schema and seed initial data if tables are empty."""
    conn = get_conn()
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()

        cur = conn.cursor()

        # Seed donors
        cur.execute("SELECT COUNT(*) FROM donors")
        if cur.fetchone()[0] == 0:
            cur.executemany(
                "INSERT INTO donors (fullname,age,blood_group,city,phone,email,last_donation_date,availability) "
                "VALUES (?,?,?,?,?,?,?,?)",
                SEED_DONORS
            )

        # Seed alerts
        cur.execute("SELECT COUNT(*) FROM emergency_alerts")
        if cur.fetchone()[0] == 0:
            cur.executemany(
                "INSERT INTO emergency_alerts (patient_name,blood_group,hospital,city,phone,required_units) "
                "VALUES (?,?,?,?,?,?)",
                SEED_ALERTS
            )

        # Seed messages
        cur.execute("SELECT COUNT(*) FROM contact_messages")
        if cur.fetchone()[0] == 0:
            cur.executemany(
                "INSERT INTO contact_messages (name,email,subject,message) VALUES (?,?,?,?)",
                SEED_MESSAGES
            )

        # Seed testimonials
        cur.execute("SELECT COUNT(*) FROM testimonials")
        if cur.fetchone()[0] == 0:
            cur.executemany(
                "INSERT INTO testimonials (name,city,blood_group,message,rating) VALUES (?,?,?,?,?)",
                SEED_TESTIMONIALS
            )

        # Seed a sample donor request (after donors exist)
        cur.execute("SELECT COUNT(*) FROM donor_requests")
        if cur.fetchone()[0] == 0:
            cur.execute(
                "INSERT INTO donor_requests (donor_id,requester_name,requester_phone,message,status) "
                "VALUES (1,'Vikram Malhotra','+91 99999 88888',"
                "'Hi Rahul, we need O+ blood urgently at Nanavati Hospital for a bypass surgery tomorrow.','Pending')"
            )

        conn.commit()
        print("[DB] Schema ready and data seeded.")
    finally:
        conn.close()


# ─────────────────────────────────────────────────────────────────────────────
# Generic helpers
# ─────────────────────────────────────────────────────────────────────────────

def db_query_all(sql: str, params: tuple = ()) -> List[Dict]:
    conn = get_conn()
    try:
        cur = conn.execute(sql, params)
        return [dict(row) for row in cur.fetchall()]
    finally:
        conn.close()


def db_query_one(sql: str, params: tuple = ()) -> Optional[Dict]:
    conn = get_conn()
    try:
        cur = conn.execute(sql, params)
        row = cur.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def db_execute(sql: str, params: tuple = ()) -> Dict:
    """Run INSERT/UPDATE/DELETE; return lastrowid and rowcount."""
    conn = get_conn()
    try:
        cur = conn.execute(sql, params)
        conn.commit()
        return {"id": cur.lastrowid, "changes": cur.rowcount}
    finally:
        conn.close()


# ─────────────────────────────────────────────────────────────────────────────
# Domain-specific query functions
# ─────────────────────────────────────────────────────────────────────────────

# Donors ──────────────────────────────────────────────────────────────────────

def get_donors(blood_group="", city="", availability="") -> List[Dict]:
    sql = "SELECT * FROM donors WHERE 1=1"
    params: list = []

    if blood_group:
        sql += " AND blood_group = ?"
        params.append(blood_group)
    if city:
        sql += " AND city = ?"
        params.append(city)
    if availability in ("0", "1"):
        sql += " AND availability = ?"
        params.append(int(availability))

    sql += " ORDER BY registered_at DESC"
    return db_query_all(sql, tuple(params))


def get_donor_by_id(donor_id: int) -> Optional[Dict]:
    return db_query_one("SELECT * FROM donors WHERE id = ?", (donor_id,))


def create_donor(data: Dict) -> Dict:
    avail = 1 if data.get("availability") in (1, "1", "on", True) else 0
    return db_execute(
        "INSERT INTO donors (fullname,age,blood_group,city,phone,email,last_donation_date,availability) "
        "VALUES (?,?,?,?,?,?,?,?)",
        (
            data["fullname"], int(data["age"]), data["blood_group"],
            data["city"], data["phone"], data["email"],
            data.get("last_donation_date") or None, avail
        )
    )


def toggle_donor_availability(donor_id: int) -> Optional[Dict]:
    donor = get_donor_by_id(donor_id)
    if not donor:
        return None
    new_avail = 0 if donor["availability"] == 1 else 1
    db_execute("UPDATE donors SET availability = ? WHERE id = ?", (new_avail, donor_id))
    return {"availability": new_avail}


def delete_donor(donor_id: int) -> bool:
    res = db_execute("DELETE FROM donors WHERE id = ?", (donor_id,))
    return res["changes"] > 0


def search_donors(query: str) -> List[Dict]:
    q = f"%{query}%"
    return db_query_all(
        "SELECT * FROM donors WHERE fullname LIKE ? OR city LIKE ? OR blood_group LIKE ? "
        "ORDER BY registered_at DESC",
        (q, q, q)
    )


# Emergency Alerts ─────────────────────────────────────────────────────────────

def get_active_alerts() -> list[dict]:
    return db_query_all(
        "SELECT * FROM emergency_alerts WHERE status='Active' ORDER BY created_at DESC"
    )


def get_all_alerts() -> list[dict]:
    return db_query_all("SELECT * FROM emergency_alerts ORDER BY created_at DESC")


def create_alert(data: dict) -> dict:
    return db_execute(
        "INSERT INTO emergency_alerts (patient_name,blood_group,hospital,city,phone,required_units,status) "
        "VALUES (?,?,?,?,?,?,?)",
        (
            data["patient_name"], data["blood_group"], data["hospital"],
            data["city"], data["phone"],
            int(data.get("required_units", 1)), "Active"
        )
    )


def resolve_alert(alert_id: int) -> bool:
    res = db_execute(
        "UPDATE emergency_alerts SET status='Resolved' WHERE id=?", (alert_id,)
    )
    return res["changes"] > 0


# Contact Messages ─────────────────────────────────────────────────────────────

def create_contact_message(data: dict) -> dict:
    return db_execute(
        "INSERT INTO contact_messages (name,email,subject,message) VALUES (?,?,?,?)",
        (data["name"], data["email"], data["subject"], data["message"])
    )


def get_all_messages() -> list[dict]:
    return db_query_all("SELECT * FROM contact_messages ORDER BY created_at DESC")


# Donor Requests ────────────────────────────────────────────────────────────────

def create_donor_request(donor_id: int, data: dict) -> dict:
    return db_execute(
        "INSERT INTO donor_requests (donor_id,requester_name,requester_phone,message,status) "
        "VALUES (?,?,?,?,'Pending')",
        (donor_id, data["requester_name"], data["requester_phone"], data["message"])
    )


def get_all_donor_requests() -> list[dict]:
    return db_query_all(
        "SELECT dr.*, d.fullname AS donor_name, d.blood_group AS donor_blood, d.phone AS donor_phone "
        "FROM donor_requests dr "
        "JOIN donors d ON dr.donor_id = d.id "
        "ORDER BY dr.created_at DESC"
    )


# Testimonials ──────────────────────────────────────────────────────────────────

def get_testimonials(approved_only=True) -> list[dict]:
    if approved_only:
        return db_query_all(
            "SELECT * FROM testimonials WHERE approved=1 ORDER BY created_at DESC"
        )
    return db_query_all("SELECT * FROM testimonials ORDER BY created_at DESC")


def create_testimonial(data: dict) -> dict:
    return db_execute(
        "INSERT INTO testimonials (name,city,blood_group,message,rating) VALUES (?,?,?,?,?)",
        (
            data["name"], data["city"],
            data.get("blood_group", ""),
            data["message"],
            int(data.get("rating", 5))
        )
    )


# Dashboard Stats ───────────────────────────────────────────────────────────────

def get_dashboard_stats() -> dict:
    total_donors   = db_query_one("SELECT COUNT(*) AS n FROM donors")["n"]
    active_donors  = db_query_one("SELECT COUNT(*) AS n FROM donors WHERE availability=1")["n"]
    cities_covered = db_query_one("SELECT COUNT(DISTINCT city) AS n FROM donors")["n"]
    resolved_count = db_query_one(
        "SELECT COUNT(*) AS n FROM emergency_alerts WHERE status='Resolved'"
    )["n"]

    blood_rows = db_query_all(
        "SELECT blood_group, COUNT(*) AS cnt FROM donors GROUP BY blood_group"
    )
    blood_stats = {g: 0 for g in ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")}
    for row in blood_rows:
        if row["blood_group"] in blood_stats:
            blood_stats[row["blood_group"]] = row["cnt"]

    recent_donors = db_query_all(
        "SELECT fullname, blood_group, city, registered_at "
        "FROM donors ORDER BY registered_at DESC LIMIT 6"
    )

    city_rows = db_query_all(
        "SELECT city, COUNT(*) AS cnt FROM donors GROUP BY city ORDER BY cnt DESC"
    )
    city_stats = {r["city"]: r["cnt"] for r in city_rows}

    return {
        "totalDonors":       total_donors,
        "activeDonors":      active_donors,
        "citiesCovered":     cities_covered,
        "requestsFulfilled": resolved_count + 312,
        "bloodGroupStats":   blood_stats,
        "recentDonors":      recent_donors,
        "cityStats":         city_stats,
    }
