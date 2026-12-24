import type { Env } from "../_lib/types";
import { errorJson, getClientIp, isSameOrigin, json } from "../_lib/http";
import { checkRateLimit } from "../_lib/ratelimit";
import { pruneClientLogs, scrubText } from "../_lib/telemetry_log";

const MAX_BODY_BYTES = 16 * 1024;
const ALLOWED_LEVELS = new Set(["error", "warn", "info"]);
const ALLOWED_KINDS = new Set([
  "js_error",
  "unhandled_rejection",
  "raf_tick",
  "freeze",
  "stall",
  "server_error",
  "manual",
  "test",
]);

function safeJsonCap(value: unknown, maxLen: number, fallback: string): string {
  if (value === undefined || value === null) return fallback;
  try {
    const str = typeof value === "string" ? value : JSON.stringify(value);
    return scrubText(str, maxLen);
  } catch {
    return fallback;
  }
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  if (!isSameOrigin(request)) {
    return errorJson("Cross-origin request rejected", 403);
  }

  const contentLen = Number(request.headers.get("Content-Length") || 0);
  if (contentLen > MAX_BODY_BYTES) {
    return errorJson("Telemetry payload too large", 413);
  }

  let rawText = "";
  try {
    rawText = await request.text();
  } catch {
    return errorJson("Unable to read body", 400);
  }
  if (!rawText || rawText.length > MAX_BODY_BYTES) {
    return errorJson("Telemetry payload empty or too large", rawText ? 413 : 400);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return errorJson("Invalid JSON object", 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return errorJson("Malformed JSON", 400);
  }

  const ip = getClientIp(request);
  const rawSess = typeof body.session_id === "string" ? body.session_id : "anon";
  const sessionId = rawSess.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 48) || "anon";

  try {
    const [ipRl, sessRl] = await Promise.all([
      checkRateLimit(env.DB, `tel_ip:${ip}`, 30, 60),
      checkRateLimit(env.DB, `tel_s:${sessionId}`, 20, 60),
    ]);
    if (!ipRl.allowed || !sessRl.allowed) {
      return errorJson("Telemetry rate limit exceeded", 429, {
        "Retry-After": String(Math.max(ipRl.retryAfterSec, sessRl.retryAfterSec, 10)),
      });
    }
  } catch {
    // Rate-limit failure should not drop crash reports
  }

  const level = typeof body.level === "string" && ALLOWED_LEVELS.has(body.level) ? body.level : "error";
  const kind = typeof body.kind === "string" && ALLOWED_KINDS.has(body.kind) ? body.kind : "js_error";
  const build = scrubText(typeof body.build === "string" ? body.build : "", 32);
  const mapIndex =
    typeof body.map_index === "number" && Number.isInteger(body.map_index) && body.map_index >= -1 && body.map_index <= 999
      ? body.map_index
      : null;
  const difficulty = scrubText(typeof body.difficulty === "string" ? body.difficulty : "", 16);
  const mode = scrubText(typeof body.mode === "string" ? body.mode : "", 24);
  const viewport = scrubText(typeof body.viewport === "string" ? body.viewport : "", 24);
  const message = scrubText(typeof body.message === "string" ? body.message : "(no message)", 1000);
  const stack = scrubText(typeof body.stack === "string" ? body.stack : "", 4000);
  const stateJson = safeJsonCap(body.state, 3000, "{}");

  let crumbs = body.breadcrumbs;
  if (Array.isArray(crumbs) && crumbs.length > 60) {
    crumbs = crumbs.slice(-60);
  }
  const breadcrumbsJson = safeJsonCap(crumbs, 6000, "[]");
  const ua = scrubText(request.headers.get("User-Agent") || "", 180);
  const now = Math.floor(Date.now() / 1000);

  try {
    await env.DB.prepare(
      `INSERT INTO client_logs
        (created_at, session_id, level, kind, build, map_index, difficulty, mode, viewport, message, stack, state_json, breadcrumbs_json, user_agent)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`,
    )
      .bind(
        now,
        sessionId,
        level,
        kind,
        build,
        mapIndex,
        difficulty,
        mode,
        viewport,
        message,
        stack,
        stateJson,
        breadcrumbsJson,
        ua,
      )
      .run();

    if (typeof waitUntil === "function") {
      waitUntil(pruneClientLogs(env.DB));
    } else {
      await pruneClientLogs(env.DB);
    }
    return json({ ok: true }, 202);
  } catch (err) {
    return errorJson(
      err instanceof Error ? "Failed to store log" : "Failed to store log",
      500,
    );
  }
};

export const onRequest: PagesFunction<Env> = async () =>
  errorJson("Use POST", 405, { Allow: "POST" });
