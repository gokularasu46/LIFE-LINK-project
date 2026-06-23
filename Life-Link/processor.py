"""
LifeLink — Background Data Processor  (processor.py)
=====================================================
Runs as a standalone Python process that periodically:

  1. Audits and cleans stale / duplicate data in the DB
  2. Generates a JSON analytics report file  (analytics_report.json)
  3. Logs a summary of all network activity to  processor.log
  4. Auto-resolves emergency alerts older than 72 hours
  5. Flags donors who haven't donated in over 180 days

Usage (runs forever, press Ctrl+C to stop):
    python processor.py

Or run once and exit:
    python processor.py --once
"""

import sys
import json
import logging
import time
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from collections import Counter

# ── Use the same database module as the Flask app ────────────────────────────
import database as db

# ─────────────────────────────────────────────────────────────────────────────
# Configuration
# ─────────────────────────────────────────────────────────────────────────────

BASE_DIR         = Path(__file__).parent
REPORT_PATH      = BASE_DIR / "analytics_report.json"
LOG_PATH         = BASE_DIR / "processor.log"
RUN_INTERVAL_SEC = 60          # how often the processor runs (seconds)
ALERT_TTL_HOURS  = 72          # auto-resolve alerts older than this
INACTIVE_DAYS    = 180         # flag donors inactive this many days

# ─────────────────────────────────────────────────────────────────────────────
# Logging Setup
# ─────────────────────────────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.FileHandler(str(LOG_PATH), encoding="utf-8"),
        logging.StreamHandler(sys.stdout),
    ]
)
log = logging.getLogger("LifeLinkProcessor")


# ─────────────────────────────────────────────────────────────────────────────
# Task 1 — Stale Alert Auto-Resolution
# ─────────────────────────────────────────────────────────────────────────────

def task_auto_resolve_stale_alerts() -> int:
    """
    Marks Active alerts as 'Auto-Resolved' if they are older than ALERT_TTL_HOURS.
    Returns the number of alerts resolved.
    """
    cutoff = (datetime.now() - timedelta(hours=ALERT_TTL_HOURS)).isoformat(sep=" ")
    alerts = db.db_query_all(
        "SELECT id, patient_name, created_at FROM emergency_alerts "
        "WHERE status = 'Active' AND created_at < ?",
        (cutoff,)
    )

    resolved = 0
    for alert in alerts:
        db.db_execute(
            "UPDATE emergency_alerts SET status = 'Auto-Resolved' WHERE id = ?",
            (alert["id"],)
        )
        log.info(f"  [AUTO-RESOLVE] Alert #{alert['id']} for '{alert['patient_name']}' auto-resolved (>72h old).")
        resolved += 1

    return resolved


# ─────────────────────────────────────────────────────────────────────────────
# Task 2 — Inactive Donor Flagging
# ─────────────────────────────────────────────────────────────────────────────

def task_flag_inactive_donors() -> list[dict]:
    """
    Returns list of donors whose last_donation_date is older than INACTIVE_DAYS.
    Does NOT update the DB — just produces a report.
    """
    cutoff = (datetime.now() - timedelta(days=INACTIVE_DAYS)).date().isoformat()
    inactive = db.db_query_all(
        "SELECT id, fullname, city, blood_group, last_donation_date "
        "FROM donors "
        "WHERE last_donation_date IS NOT NULL AND last_donation_date < ? AND availability = 1",
        (cutoff,)
    )
    for d in inactive:
        log.warning(
            f"  [INACTIVE] Donor '{d['fullname']}' ({d['blood_group']}, {d['city']}) "
            f"— last donated {d['last_donation_date']}"
        )
    return inactive


# ─────────────────────────────────────────────────────────────────────────────
# Task 3 — Duplicate Detection
# ─────────────────────────────────────────────────────────────────────────────

def task_detect_duplicate_donors() -> list[tuple]:
    """
    Checks for donors with identical (email) or (phone + blood_group).
    Returns list of duplicate groups.
    """
    donors = db.db_query_all("SELECT id, fullname, email, phone, blood_group FROM donors")

    emails: Counter = Counter()
    phones: Counter = Counter()
    for d in donors:
        if d.get("email"):
            emails[d["email"].lower()] += 1
        if d.get("phone"):
            phones[(d["phone"].replace(" ", ""), d["blood_group"])] += 1

    duplicates: list[tuple] = []
    for email, count in emails.items():
        if count > 1:
            matches = [d for d in donors if d.get("email", "").lower() == email]
            duplicates.append(("email", email, matches))
            log.warning(f"  [DUPLICATE] Email '{email}' registered {count} times.")

    for (phone, bg), count in phones.items():
        if count > 1:
            matches = [d for d in donors if d.get("phone", "").replace(" ", "") == phone and d.get("blood_group") == bg]
            duplicates.append(("phone+blood", f"{phone}/{bg}", matches))
            log.warning(f"  [DUPLICATE] Phone+Blood '{phone}/{bg}' registered {count} times.")

    return duplicates


# ─────────────────────────────────────────────────────────────────────────────
# Task 4 — Analytics Report Generation
# ─────────────────────────────────────────────────────────────────────────────

def task_generate_analytics_report(inactive_donors: list[dict]) -> dict:
    """
    Builds a comprehensive JSON analytics report and writes it to disk.
    """
    donors    = db.db_query_all("SELECT * FROM donors")
    alerts    = db.db_query_all("SELECT * FROM emergency_alerts")
    messages  = db.db_query_all("SELECT * FROM contact_messages")
    requests_ = db.db_query_all("SELECT * FROM donor_requests")
    tests     = db.db_query_all("SELECT * FROM testimonials WHERE approved = 1")

    total = len(donors) or 1

    # Blood group supply distribution
    blood_supply: dict[str, int] = {}
    for d in donors:
        bg = d.get("blood_group", "?")
        blood_supply[bg] = blood_supply.get(bg, 0) + 1

    # Blood group demand from alerts
    blood_demand: dict[str, int] = {}
    for a in alerts:
        bg = a.get("blood_group", "?")
        blood_demand[bg] = blood_demand.get(bg, 0) + (a.get("required_units") or 1)

    # City distribution
    city_dist: dict[str, int] = {}
    for d in donors:
        c = d.get("city", "Unknown")
        city_dist[c] = city_dist.get(c, 0) + 1

    # Age stats
    ages = [d.get("age", 0) for d in donors if d.get("age")]
    avg_age = round(sum(ages) / len(ages), 1) if ages else 0

    # Availability
    available = sum(1 for d in donors if d.get("availability") == 1)

    # Alert stats
    active_alerts   = [a for a in alerts if a.get("status") == "Active"]
    resolved_alerts = [a for a in alerts if a.get("status") in ("Resolved", "Auto-Resolved")]

    # Registration trend (last 14 days)
    today = datetime.now().date()
    trend: dict[str, int] = {}
    for i in range(13, -1, -1):
        day = (today - timedelta(days=i)).isoformat()
        trend[day] = 0
    for d in donors:
        reg_date = (d.get("registered_at") or "")[:10]
        if reg_date in trend:
            trend[reg_date] += 1

    # Critical blood shortage detection
    all_groups = {"A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"}
    shortage_groups = [
        bg for bg in all_groups
        if blood_supply.get(bg, 0) < blood_demand.get(bg, 0)
    ]

    # Rating summary for testimonials
    ratings = [t.get("rating", 5) for t in tests]
    avg_rating = round(sum(ratings) / len(ratings), 2) if ratings else 0.0

    report = {
        "generated_at": datetime.now().isoformat(),
        "summary": {
            "total_donors":        len(donors),
            "available_donors":    available,
            "unavailable_donors":  len(donors) - available,
            "availability_rate_pct": round(available / total * 100, 1),
            "average_donor_age":   avg_age,
            "total_alerts":        len(alerts),
            "active_alerts":       len(active_alerts),
            "resolved_alerts":     len(resolved_alerts),
            "total_messages":      len(messages),
            "total_requests":      len(requests_),
            "total_testimonials":  len(tests),
            "avg_testimonial_rating": avg_rating,
        },
        "blood_supply":   blood_supply,
        "blood_demand":   blood_demand,
        "shortage_groups": shortage_groups,
        "city_distribution": dict(sorted(city_dist.items(), key=lambda x: -x[1])),
        "registration_trend_14d": trend,
        "inactive_donors_count": len(inactive_donors),
        "inactive_donor_ids":    [d["id"] for d in inactive_donors],
        "critical_flags": {
            "has_critical_shortage": len(shortage_groups) > 0,
            "shortage_blood_groups": shortage_groups,
            "unresolved_old_alerts": len(active_alerts),
        },
    }

    # Write report to disk
    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, default=str)

    log.info(f"  [REPORT] Analytics report written → {REPORT_PATH.name}")
    return report


# ─────────────────────────────────────────────────────────────────────────────
# Task 5 — Activity Log Summary
# ─────────────────────────────────────────────────────────────────────────────

def task_log_activity_summary():
    """Prints a concise summary of all current DB records."""
    stats = db.get_dashboard_stats()
    log.info("─" * 56)
    log.info(f"  📋 Total Donors          : {stats['totalDonors']}")
    log.info(f"  ✅  Active (available)    : {stats['activeDonors']}")
    log.info(f"  🏙  Cities Covered        : {stats['citiesCovered']}")
    log.info(f"  🩸 Requests Fulfilled    : {stats['requestsFulfilled']}")
    blood = stats["bloodGroupStats"]
    log.info(f"  🔴 Blood Groups  →  A+:{blood.get('A+',0)}  A-:{blood.get('A-',0)}  "
             f"B+:{blood.get('B+',0)}  B-:{blood.get('B-',0)}  "
             f"AB+:{blood.get('AB+',0)}  AB-:{blood.get('AB-',0)}  "
             f"O+:{blood.get('O+',0)}  O-:{blood.get('O-',0)}")
    log.info("─" * 56)


# ─────────────────────────────────────────────────────────────────────────────
# Main Processing Cycle
# ─────────────────────────────────────────────────────────────────────────────

def run_cycle():
    log.info("═" * 56)
    log.info(f"  🔄  Processor cycle started at {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")

    # Task 1 — Auto-resolve stale alerts
    resolved = task_auto_resolve_stale_alerts()
    log.info(f"  Task 1: Auto-resolved {resolved} stale alert(s).")

    # Task 2 — Inactive donors
    inactive = task_flag_inactive_donors()
    log.info(f"  Task 2: Found {len(inactive)} inactive donor(s).")

    # Task 3 — Duplicate detection
    dupes = task_detect_duplicate_donors()
    log.info(f"  Task 3: Found {len(dupes)} duplicate group(s).")

    # Task 4 — Analytics report
    report = task_generate_analytics_report(inactive)
    log.info(f"  Task 4: Report generated — {len(report)} top-level sections.")

    # Task 5 — Activity summary
    task_log_activity_summary()

    log.info("  ✅  Cycle complete.")


# ─────────────────────────────────────────────────────────────────────────────
# Entry Point
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    # Ensure DB is ready before processing
    db.init_db()

    once = "--once" in sys.argv

    print()
    print("╔══════════════════════════════════════════════════════╗")
    print("║   LifeLink Background Data Processor                ║")
    print("╚══════════════════════════════════════════════════════╝")
    print(f"  DB       : {db.DB_PATH}")
    print(f"  Report   : {REPORT_PATH}")
    print(f"  Log file : {LOG_PATH}")
    if once:
        print("  Mode     : Single run (--once)")
    else:
        print(f"  Mode     : Recurring every {RUN_INTERVAL_SEC}s (Ctrl+C to stop)")
    print()

    try:
        run_cycle()
        if not once:
            while True:
                time.sleep(RUN_INTERVAL_SEC)
                run_cycle()
    except KeyboardInterrupt:
        log.info("Processor stopped by user.")
        print("\n  Processor stopped.")
