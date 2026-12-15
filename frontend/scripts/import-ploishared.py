#!/usr/bin/env python3
"""Export source contacts to private workspace storage using PyMySQL.

Run from any directory: python3 frontend/scripts/import-ploishared.py
Requires PyMySQL and the private frontend/.env.mysql.local file.
Preserves source values, including phone formatting and NULLs.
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
    config = {}
    for line in (frontend / ".env.mysql.local").read_text().splitlines():
        if line.strip() and not line.startswith("#"):
            key, value = line.split("=", 1)
            config[key] = value
    connection = pymysql.connect(
        host=config["MYSQL_SOURCE_HOST"],
        port=int(config["MYSQL_SOURCE_PORT"]),
        user=config["MYSQL_SOURCE_USER"],
        password=config["MYSQL_SOURCE_PASSWORD"],
        database=config["MYSQL_SOURCE_DATABASE"],
        charset="utf8mb4",
        connect_timeout=10,
        read_timeout=60,
        cursorclass=pymysql.cursors.DictCursor,
    )
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT username, email, old_id, phone_number "
                "FROM users ORDER BY username, email, old_id, phone_number"
            )
            rows = cursor.fetchall()
    finally:
        connection.close()

    exported_at = datetime.now(timezone.utc)
    destination = frontend / "data/imports/ploishared" / exported_at.strftime("%Y%m%dT%H%M%S.%fZ")
    destination.mkdir(parents=True, mode=0o700)
    payload = (json.dumps(rows, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    data_path = destination / "users.json"
    data_path.write_bytes(payload)
    manifest = {
        "exportedAt": exported_at.isoformat(),
        "source": {
            "host": config["MYSQL_SOURCE_HOST"],
            "database": config["MYSQL_SOURCE_DATABASE"],
            "table": "users",
        },
        "columns": ["username", "email", "old_id", "phone_number"],
        "rows": len(rows),
        "rowsWithPhone": sum(bool(str(row["phone_number"] or "").strip()) for row in rows),
        "sha256": hashlib.sha256(payload).hexdigest(),
        "file": "users.json",
        "destination": "Private workspace snapshot; not applied to PostgreSQL users.",
    }
    (destination / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    assert len(json.loads(data_path.read_bytes())) == manifest["rows"]
    print(json.dumps({"directory": str(destination), "rows": manifest["rows"],
                      "rowsWithPhone": manifest["rowsWithPhone"]}))


if __name__ == "__main__":
    main()
