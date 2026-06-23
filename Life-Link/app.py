"""
LifeLink -- Python Flask Backend  (app.py)
==========================================
Complete REST API server for the LifeLink web application.
Compatible with Python 3.10+ on Windows (cp1252 safe).

Endpoints:
  GET    /api/health
  GET    /api/stats
  GET    /api/donors
  POST   /api/donors
  GET    /api/donors/<id>
  DELETE /api/donors/<id>
  POST   /api/donors/<id>/contact
  POST   /api/donors/<id>/toggle-availability
  GET    /api/search
  GET    /api/alerts
  GET    /api/alerts/all
  POST   /api/alerts
  POST   /api/alerts/<id>/resolve
  POST   /api/contact
  GET    /api/testimonials
  POST   /api/testimonials
  GET    /api/admin/data
  GET    /api/analytics
  GET    /api/export/donors
  GET    /api/export/alerts
  GET    /api/export/messages

Run:  python app.py
"""

import os
import csv
import io
import sys
from datetime import datetime, timedelta
from functools import wraps
from pathlib import Path

# Force UTF-8 output on Windows
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

from flask import Flask, request, jsonify, send_from_directory, make_response
from flask_cors import CORS

import database as db

# ---------------------------------------------------------------------------
# App Configuration
# ---------------------------------------------------------------------------

BASE_DIR = Path(__file__).parent
PORT     = int(os.environ.get("PORT", 5000))

app = Flask(__name__, static_folder=str(BASE_DIR), static_url_path="")
CORS(app)

# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------

print("  LifeLink Python Backend -- Initialising ...")
db.init_db()

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def require_fields(*fields):
    """Decorator: return 400 if required JSON fields are missing."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            data = request.get_json(silent=True) or {}
            missing = [f for f in fields if not data.get(f)]
            if missing:
                return jsonify({"error": "Missing required fields: " + ", ".join(missing)}), 400
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def ok(data=None, **extra):
    payload = {"success": True}
    if data is not None:
        payload.update(data if isinstance(data, dict) else {"data": data})
    payload.update(extra)
    return jsonify(payload)


def err(message, status=400):
    return jsonify({"error": message}), status


# ---------------------------------------------------------------------------
# Static Files
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    return send_from_directory(str(BASE_DIR), "index.html")


@app.route("/<path:filename>")
def static_files(filename):
    file_path = BASE_DIR / filename
    if file_path.exists() and file_path.is_file():
        return send_from_directory(str(BASE_DIR), filename)
    return err("File not found", 404)


# ---------------------------------------------------------------------------
# Health Check
# ---------------------------------------------------------------------------

@app.route("/api/health")
def health():
    return ok({
        "status":    "healthy",
        "backend":   "Python/Flask 3.x",
        "version":   "2.0.0",
        "db_path":   str(db.DB_PATH),
        "timestamp": datetime.now().isoformat(),
    })


# ---------------------------------------------------------------------------
# Dashboard Stats
# ---------------------------------------------------------------------------

@app.route("/api/stats")
def stats():
    try:
        return jsonify(db.get_dashboard_stats())
    except Exception as e:
        return err(str(e), 500)


# ---------------------------------------------------------------------------
# Donors
# ---------------------------------------------------------------------------

@app.route("/api/donors", methods=["GET"])
def list_donors():
    try:
        blood = request.args.get("blood_group", "")
        city  = request.args.get("city", "")
        avail = request.args.get("availability", "")
        if avail == "Available":
            avail = "1"
        elif avail == "Unavailable":
            avail = "0"
        return jsonify(db.get_donors(blood, city, avail))
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/donors", methods=["POST"])
@require_fields("fullname", "age", "blood_group", "city", "phone", "email")
def register_donor():
    try:
        data   = request.get_json()
        result = db.create_donor(data)
        return ok(donorId=result["id"])
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/donors/<int:donor_id>", methods=["GET"])
def get_donor(donor_id):
    donor = db.get_donor_by_id(donor_id)
    if not donor:
        return err("Donor not found", 404)
    return jsonify(donor)


@app.route("/api/donors/<int:donor_id>", methods=["DELETE"])
def delete_donor(donor_id):
    try:
        success = db.delete_donor(donor_id)
        if not success:
            return err("Donor not found", 404)
        return ok()
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/donors/<int:donor_id>/contact", methods=["POST"])
@require_fields("requester_name", "requester_phone", "message")
def contact_donor(donor_id):
    try:
        if not db.get_donor_by_id(donor_id):
            return err("Donor not found", 404)
        db.create_donor_request(donor_id, request.get_json())
        return ok()
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/donors/<int:donor_id>/toggle-availability", methods=["POST"])
def toggle_availability(donor_id):
    try:
        result = db.toggle_donor_availability(donor_id)
        if result is None:
            return err("Donor not found", 404)
        return ok(**result)
    except Exception as e:
        return err(str(e), 500)


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------

@app.route("/api/search")
def search():
    query = request.args.get("q", "").strip()
    if not query:
        return jsonify([])
    try:
        return jsonify(db.search_donors(query))
    except Exception as e:
        return err(str(e), 500)


# ---------------------------------------------------------------------------
# Emergency Alerts
# ---------------------------------------------------------------------------

@app.route("/api/alerts", methods=["GET"])
def active_alerts():
    try:
        return jsonify(db.get_active_alerts())
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/alerts/all", methods=["GET"])
def all_alerts():
    try:
        return jsonify(db.get_all_alerts())
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/alerts", methods=["POST"])
@require_fields("patient_name", "blood_group", "hospital", "city", "phone")
def create_alert():
    try:
        result = db.create_alert(request.get_json())
        return ok(alertId=result["id"])
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/alerts/<int:alert_id>/resolve", methods=["POST"])
def resolve_alert(alert_id):
    try:
        if not db.resolve_alert(alert_id):
            return err("Alert not found or already resolved", 404)
        return ok()
    except Exception as e:
        return err(str(e), 500)


# ---------------------------------------------------------------------------
# Contact Messages
# ---------------------------------------------------------------------------

@app.route("/api/contact", methods=["POST"])
@require_fields("name", "email", "subject", "message")
def contact_form():
    try:
        db.create_contact_message(request.get_json())
        return ok()
    except Exception as e:
        return err(str(e), 500)


# ---------------------------------------------------------------------------
# Testimonials
# ---------------------------------------------------------------------------

@app.route("/api/testimonials", methods=["GET"])
def get_testimonials():
    try:
        return jsonify(db.get_testimonials(approved_only=True))
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/testimonials", methods=["POST"])
@require_fields("name", "city", "message")
def post_testimonial():
    try:
        result = db.create_testimonial(request.get_json())
        return ok(testimonialId=result["id"])
    except Exception as e:
        return err(str(e), 500)


# ---------------------------------------------------------------------------
# Admin Full Data View
# ---------------------------------------------------------------------------

@app.route("/api/admin/data", methods=["GET"])
def admin_data():
    try:
        return jsonify({
            "donors":       db.db_query_all("SELECT * FROM donors ORDER BY registered_at DESC"),
            "alerts":       db.get_all_alerts(),
            "messages":     db.get_all_messages(),
            "requests":     db.get_all_donor_requests(),
            "testimonials": db.db_query_all("SELECT * FROM testimonials ORDER BY created_at DESC"),
        })
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/testimonials/<int:t_id>/toggle-approval", methods=["POST"])
def toggle_testimonial_approval(t_id):
    try:
        t = db.db_query_one("SELECT approved FROM testimonials WHERE id = ?", (t_id,))
        if not t:
            return err("Testimonial not found", 404)
        new_val = 0 if t["approved"] == 1 else 1
        db.db_execute("UPDATE testimonials SET approved = ? WHERE id = ?", (new_val, t_id))
        return ok(approved=new_val)
    except Exception as e:
        return err(str(e), 500)


@app.route("/api/testimonials/<int:t_id>", methods=["DELETE"])
def delete_testimonial(t_id):
    try:
        res = db.db_execute("DELETE FROM testimonials WHERE id = ?", (t_id,))
        if res["changes"] == 0:
            return err("Testimonial not found", 404)
        return ok()
    except Exception as e:
        return err(str(e), 500)


# ---------------------------------------------------------------------------
# Analytics (Python-exclusive)
# ---------------------------------------------------------------------------

@app.route("/api/analytics", methods=["GET"])
def analytics():
    try:
        donors    = db.db_query_all("SELECT * FROM donors")
        alerts    = db.db_query_all("SELECT * FROM emergency_alerts")
        requests_ = db.db_query_all("SELECT * FROM donor_requests")

        total = len(donors) or 1

        # Blood group distribution
        blood_count = {}
        for d in donors:
            bg = d.get("blood_group", "Unknown")
            blood_count[bg] = blood_count.get(bg, 0) + 1
        blood_dist = [
            {"blood_group": bg, "count": cnt, "percentage": round(cnt / total * 100, 1)}
            for bg, cnt in sorted(blood_count.items(), key=lambda x: -x[1])
        ]

        # City ranking
        city_count = {}
        for d in donors:
            c = d.get("city", "Unknown")
            city_count[c] = city_count.get(c, 0) + 1
        city_ranking = [
            {"city": c, "count": n, "percentage": round(n / total * 100, 1)}
            for c, n in sorted(city_count.items(), key=lambda x: -x[1])
        ]

        # Age distribution
        age_buckets = {"18-25": 0, "26-35": 0, "36-45": 0, "46-55": 0, "56+": 0}
        for d in donors:
            age = d.get("age", 0)
            if   age <= 25: age_buckets["18-25"] += 1
            elif age <= 35: age_buckets["26-35"] += 1
            elif age <= 45: age_buckets["36-45"] += 1
            elif age <= 55: age_buckets["46-55"] += 1
            else:           age_buckets["56+"]   += 1
        age_dist = [{"range": r, "count": c} for r, c in age_buckets.items()]

        # Availability
        available  = sum(1 for d in donors if d.get("availability") == 1)
        avail_rate = round(available / total * 100, 1) if total else 0

        # Alert summary
        active_count   = sum(1 for a in alerts if a.get("status") == "Active")
        resolved_count = sum(1 for a in alerts if a.get("status") in ("Resolved", "Auto-Resolved"))

        # Demand by blood group
        demand = {}
        for a in alerts:
            bg = a.get("blood_group", "Unknown")
            demand[bg] = demand.get(bg, 0) + 1
        demand_list = [
            {"blood_group": bg, "requests": cnt}
            for bg, cnt in sorted(demand.items(), key=lambda x: -x[1])
        ]

        # Supply vs demand gap
        all_bgs = set(blood_count) | set(demand)
        supply_demand_gap = sorted([
            {
                "blood_group": bg,
                "supply":  blood_count.get(bg, 0),
                "demand":  demand.get(bg, 0),
                "surplus": blood_count.get(bg, 0) - demand.get(bg, 0)
            }
            for bg in all_bgs
        ], key=lambda x: x["surplus"])

        # Registration trend (last 7 days)
        today     = datetime.now().date()
        day_trend = {}
        for i in range(6, -1, -1):
            day = (today - timedelta(days=i)).isoformat()
            day_trend[day] = 0
        for d in donors:
            reg = (d.get("registered_at") or "")[:10]
            if reg in day_trend:
                day_trend[reg] += 1
        reg_trend = [{"date": k, "count": v} for k, v in day_trend.items()]

        # Engagement
        engaged_donors = len({r["donor_id"] for r in requests_})
        engagement_rate = round(engaged_donors / total * 100, 1) if total else 0

        return jsonify({
            "summary": {
                "total_donors":      total,
                "available_donors":  available,
                "availability_rate": avail_rate,
                "total_alerts":      len(alerts),
                "active_alerts":     active_count,
                "resolved_alerts":   resolved_count,
                "engagement_rate":   engagement_rate,
            },
            "blood_distribution":    blood_dist,
            "city_ranking":          city_ranking,
            "age_distribution":      age_dist,
            "demand_by_blood_group": demand_list,
            "supply_demand_gap":     supply_demand_gap,
            "registration_trend":    reg_trend,
        })

    except Exception as e:
        return err(str(e), 500)


# ---------------------------------------------------------------------------
# CSV Export
# ---------------------------------------------------------------------------

def _make_csv(rows, filename):
    if not rows:
        return err("No data to export", 404)
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=rows[0].keys())
    writer.writeheader()
    writer.writerows(rows)
    response = make_response(output.getvalue())
    response.headers["Content-Type"] = "text/csv"
    response.headers["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


@app.route("/api/export/donors")
def export_donors():
    return _make_csv(
        db.db_query_all("SELECT * FROM donors ORDER BY registered_at DESC"),
        "lifelink_donors.csv"
    )


@app.route("/api/export/alerts")
def export_alerts():
    return _make_csv(db.get_all_alerts(), "lifelink_alerts.csv")


@app.route("/api/export/messages")
def export_messages():
    return _make_csv(db.get_all_messages(), "lifelink_messages.csv")


# ---------------------------------------------------------------------------
# Error Handlers
# ---------------------------------------------------------------------------

@app.errorhandler(404)
def not_found(_):
    return err("Resource not found", 404)


@app.errorhandler(405)
def method_not_allowed(_):
    return err("Method not allowed", 405)


@app.errorhandler(500)
def server_error(e):
    return err("Internal server error: " + str(e), 500)


# ---------------------------------------------------------------------------
# Entry Point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    print("")
    print("  LifeLink Python/Flask backend is running at:")
    print("  http://localhost:" + str(PORT))
    print("  Analytics -> http://localhost:" + str(PORT) + "/api/analytics")
    print("  Health    -> http://localhost:" + str(PORT) + "/api/health")
    print("  DB file   -> " + str(db.DB_PATH))
    print("")
    app.run(host="0.0.0.0", port=PORT, debug=True, use_reloader=False)
