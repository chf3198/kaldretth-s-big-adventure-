// Shared D1 telemetry helpers (auto-pruning + server-side 5xx capture).
// Never throws and never stores secrets/PII.

const RETENTION_SEC = 14 * 86400; // 14 days
const MAX_ROWS = 1000;

export function scrubText(input: unknown, maxLen: number): string {
  if (typeof input !== "string") return "";
  let s = input
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/(password|passwd|secret|token|cookie|authorization)\s*[:=]\s*[^\s,;&"']+/gi, "$1=[REDACTED]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[EMAIL]");
  if (s.length > maxLen) s = s.slice(0, maxLen) + "…";
  return s;
}

export async function pruneClientLogs(db: D1Database): Promise<void> {
  try {
    const cutoff = Math.floor(Date.now() / 1000) - RETENTION_SEC;
    await db
      .prepare("DELETE FROM client_logs WHERE created_at < ?1")
      .bind(cutoff)
      .run();
    await db
      .prepare(
        `DELETE FROM client_logs
         WHERE id NOT IN (SELECT id FROM client_logs ORDER BY id DESC LIMIT ?1)`,
      )
      .bind(MAX_ROWS)
      .run();
  } catch {
    // Best-effort pruning; never fail caller
  }
}

export async function logServerError(
  db: D1Database,
  endpoint: string,
  err: unknown,
  extra?: Record<string, unknown>,
): Promise<void> {
  try {
    const now = Math.floor(Date.now() / 1000);
    const msg =
      err instanceof Error
        ? `${endpoint}: ${err.name}: ${err.message}`
        : `${endpoint}: ${String(err)}`;
    const stack = err instanceof Error && err.stack ? err.stack : "";
    const stateStr = extra ? JSON.stringify(extra) : "{}";
    await db
      .prepare(
        `INSERT INTO client_logs
          (created_at, session_id, level, kind, build, map_index, difficulty, mode, viewport, message, stack, state_json, breadcrumbs_json, user_agent)
         VALUES (?1, 'server', 'error', 'server_error', 'server', NULL, '', 'api', '', ?2, ?3, ?4, '[]', '')`,
      )
      .bind(
        now,
        scrubText(msg, 1000),
        scrubText(stack, 4000),
        scrubText(stateStr, 3000),
      )
      .run();
    await pruneClientLogs(db);
  } catch {
    // Never let logging crash an endpoint
  }
}
