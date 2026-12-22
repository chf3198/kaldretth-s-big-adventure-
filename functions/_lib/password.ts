// Email + password accounts: validation and PBKDF2 hashing (Web Crypto).
import { base64UrlDecode, base64UrlEncode, constantTimeEqual } from "./crypto";

const te = new TextEncoder();

// Our own hashing parameters (not vendor values). Raise PBKDF2_ITERATIONS later if
// the platform allows; every stored hash records its own iteration count, so old
// hashes keep verifying and are re-hashed on the next successful sign-in.
// Cloudflare Workers currently rejects PBKDF2 above 100,000 iterations, so this is
// the strongest single derivation available.
export const PBKDF2_ITERATIONS = 100_000;
export const PBKDF2_SALT_BYTES = 16;
const PBKDF2_BITS = 256;
const HASH_PREFIX = "pbkdf2-sha256";
// Upper bound accepted when verifying, so a corrupt row cannot burn CPU.
const MAX_VERIFY_ITERATIONS = 100_000;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const DISPLAY_NAME_MAX_LENGTH = 32;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_PROVIDER = "password";

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (!email || email.length > EMAIL_MAX_LENGTH) return null;
  // Basic shape check: one @, no spaces, a dot in the domain.
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email)) {
    return null;
  }
  return email;
}

export function validatePassword(raw: unknown): { ok: true; password: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: "Password is required." };
  if (raw.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.` };
  }
  if (raw.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: `Password must be at most ${PASSWORD_MAX_LENGTH} characters.` };
  }
  return { ok: true, password: raw };
}

export function validateDisplayName(raw: unknown): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: "Display name is required." };
  const name = raw.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!name) return { ok: false, error: "Display name is required." };
  if ([...name].length > DISPLAY_NAME_MAX_LENGTH) {
    return { ok: false, error: `Display name must be at most ${DISPLAY_NAME_MAX_LENGTH} characters.` };
  }
  return { ok: true, name };
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const material = te.encode(password);
  const key = await crypto.subtle.importKey("raw", material, "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    PBKDF2_BITS,
  );
  return base64UrlEncode(new Uint8Array(bits));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(PBKDF2_SALT_BYTES);
  crypto.getRandomValues(salt);
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return [HASH_PREFIX, String(PBKDF2_ITERATIONS), base64UrlEncode(salt), hash].join("$");
}

export interface VerifyResult {
  ok: boolean;
  needsRehash: boolean;
}

export async function verifyPassword(password: string, stored: string | null): Promise<VerifyResult> {
  const parts = (stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== HASH_PREFIX) {
    // Spend similar time so a missing or non-password account is not distinguishable by timing.
    await derive(password, new Uint8Array(PBKDF2_SALT_BYTES), PBKDF2_ITERATIONS);
    return { ok: false, needsRehash: false };
  }
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_VERIFY_ITERATIONS) {
    return { ok: false, needsRehash: false };
  }
  let salt: Uint8Array;
  try {
    salt = base64UrlDecode(parts[2]);
  } catch {
    return { ok: false, needsRehash: false };
  }
  const hash = await derive(password, salt, iterations);
  const ok = constantTimeEqual(hash, parts[3]);
  return { ok, needsRehash: ok && iterations < PBKDF2_ITERATIONS };
}
