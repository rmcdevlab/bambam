import "./server-env";
import { config } from "../src/server/platform/config";
import { pool, transaction } from "../src/server/platform/db";
import { createSession, demoUser } from "../src/server/platform/service";
try {
  if (!config().roleSwitcher) throw new Error("Demo sessions are disabled");
  const role = process.argv[2] ?? "employee";
  // `code:<employee code>` = a session for that (test) user, e.g. a second Admin in the CR-065 e2e.
  const session = await transaction(async db => {
    if (!role.startsWith("code:")) return createSession((await demoUser(role, db)).id, null, db);
    const found = await db.query<{ id: string }>("SELECT id FROM platform.users WHERE employee_code = $1", [role.slice(5)]);
    if (!found.rows[0]) throw new Error("No such user");
    return createSession(found.rows[0].id, null, db);
  });
  // Explicit local CLI output only, matching the old cmd/devsession interface.
  process.stdout.write(session.token + "\n");
} finally { await pool().end(); }
