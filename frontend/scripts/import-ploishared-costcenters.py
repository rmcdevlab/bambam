#!/usr/bin/env python3
"""Snapshot each source user's latest booked Cost Center into private storage.

Requires PyMySQL; uses frontend/.env.mysql.local. No PostgreSQL or SSO writes.
Latest means booking.created_at DESC, booking.id DESC, across all statuses.
"""

import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path

import pymysql


def main():
    os.umask(0o077)
    frontend = Path(__file__).resolve().parents[1]
    config = dict(
        line.split("=", 1)
        for line in (frontend / ".env.mysql.local").read_text().splitlines()
        if line and not line.startswith("#")
    )
    connection = pymysql.connect(
        host=config["MYSQL_SOURCE_HOST"], port=int(config["MYSQL_SOURCE_PORT"]),
        user=config["MYSQL_SOURCE_USER"], password=config["MYSQL_SOURCE_PASSWORD"],
        database=config["MYSQL_SOURCE_DATABASE"], charset="utf8mb4",
        connect_timeout=10, read_timeout=60, cursorclass=pymysql.cursors.DictCursor,
    )
    try:
        with connection.cursor() as cursor:
            cursor.execute("SET time_zone = '+00:00'")
            cursor.execute("""
                WITH ranked AS (
                    SELECT created_by, costcenter, id, created_at,
                           ROW_NUMBER() OVER (
                               PARTITION BY created_by ORDER BY created_at DESC, id DESC
                           ) AS row_number_by_user
                    FROM booking
                    WHERE NULLIF(TRIM(costcenter), '') IS NOT NULL
                )
                SELECT u.username, u.email, u.old_id, b.costcenter AS cost_center,
                       b.id AS booking_id, b.created_at AS booking_created_at
                FROM users u
                LEFT JOIN ranked b ON b.created_by = u.username AND b.row_number_by_user = 1
                ORDER BY u.username
            """)
            rows = cursor.fetchall()
    finally:
        connection.close()

    by_email = {}
    for row in rows:
        row["normalized_email"] = (row["email"] or "").strip().lower() or None
        if row["booking_created_at"] is not None:
            row["booking_created_at"] = row["booking_created_at"].replace(tzinfo=timezone.utc).isoformat()
        if row["normalized_email"]:
            by_email.setdefault(row["normalized_email"], []).append(row)

    matched = []
    conflicts = []
    for email, candidates in sorted(by_email.items()):
        populated = [row for row in candidates if row["cost_center"] is not None]
        if not populated:
            matched.append({"email": email, "cost_center": None, "fallback_claim": "COSTCENTER_PAYMENT"})
        elif len(candidates) > 1:
            conflicts.append({"email": email, "users": candidates,
                              "reason": "Multiple source users share an email; identity review required."})
        else:
            row = populated[0]
            matched.append({"email": email, "cost_center": row["cost_center"],
                            "booking_id": row["booking_id"], "booking_created_at": row["booking_created_at"]})

    destination = frontend / "data/imports/ploishared-costcenters" / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ")
    destination.mkdir(parents=True, mode=0o700)
    files = {}
    for name, content in [("users.json", rows), ("by-email.json", matched), ("conflicts.json", conflicts)]:
        payload = (json.dumps(content, ensure_ascii=False, indent=2) + "\n").encode()
        (destination / name).write_bytes(payload)
        files[name] = {"rows": len(content), "sha256": hashlib.sha256(payload).hexdigest()}
    manifest = {
        "source": "192.168.1.52:3306/ploishared",
        "latestRule": "Latest nonblank costcenter by booking.created_at DESC, booking.id DESC; all statuses.",
        "identity": "booking.created_by = users.username; BAMBAM matching by normalized email",
        "users": len(rows),
        "usersWithCostCenter": sum(row["cost_center"] is not None for row in rows),
        "usersWithoutCostCenter": sum(row["cost_center"] is None for row in rows),
        "usersWithoutEmail": sum(row["normalized_email"] is None for row in rows),
        "conflictingEmails": len(conflicts),
        "files": files,
        "fallbackClaim": "COSTCENTER_PAYMENT",
        "destination": "Workspace snapshot only; PostgreSQL import and login fallback not implemented.",
    }
    (destination / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    for name, expected in files.items():
        payload = (destination / name).read_bytes()
        assert len(json.loads(payload)) == expected["rows"]
        assert hashlib.sha256(payload).hexdigest() == expected["sha256"]
    print(json.dumps({"directory": str(destination), **{key: manifest[key] for key in [
        "users", "usersWithCostCenter", "usersWithoutCostCenter", "usersWithoutEmail", "conflictingEmails"
    ]}}))


if __name__ == "__main__":
    main()
