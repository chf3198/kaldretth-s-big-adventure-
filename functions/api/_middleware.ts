import type { Env } from "../_lib/types";
import { errorJson } from "../_lib/http";
import { logServerError } from "../_lib/telemetry_log";

// Catches any unhandled runtime/D1 exception across all /api/* endpoints and logs it to client_logs.
export const onRequest: PagesFunction<Env> = async (ctx) => {
  try {
    return await ctx.next();
  } catch (err) {
    const url = new URL(ctx.request.url);
    const p = logServerError(ctx.env.DB, `${ctx.request.method} ${url.pathname}`, err);
    if (typeof ctx.waitUntil === "function") ctx.waitUntil(p);
    else await p;
    return errorJson("Internal server error", 500);
  }
};
