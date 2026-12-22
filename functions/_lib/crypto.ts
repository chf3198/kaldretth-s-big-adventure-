const te = new TextEncoder();
const td = new TextDecoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", te.encode(input));
  return base64UrlEncode(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    te.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, te.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

interface JwkKey extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

const jwksCache = new Map<string, { keys: JwkKey[]; fetchedAt: number }>();

async function fetchJwks(jwksUri: string, forceRefresh = false): Promise<JwkKey[]> {
  const cached = jwksCache.get(jwksUri);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < 300_000) {
    return cached.keys;
  }
  const res = await fetch(jwksUri, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Failed to fetch JWKS");
  const data = (await res.json()) as { keys?: JwkKey[] };
  if (!Array.isArray(data.keys)) throw new Error("Invalid JWKS response");
  jwksCache.set(jwksUri, { keys: data.keys, fetchedAt: Date.now() });
  return data.keys;
}

export interface OidcClaims {
  sub: string;
  iss: string;
  aud: string | string[];
  exp: number;
  iat?: number;
  nonce?: string;
  name?: string;
  picture?: string;
}

export async function verifyOidcIdToken(params: {
  idToken: string;
  jwksUri: string;
  expectedIssuer: string;
  expectedAudience: string;
  expectedNonce: string;
}): Promise<OidcClaims> {
  const parts = params.idToken.split(".");
  if (parts.length !== 3) throw new Error("Malformed ID token");
  const [headerB64, payloadB64, sigB64] = parts;

  const header = JSON.parse(td.decode(base64UrlDecode(headerB64))) as { alg?: string; kid?: string };
  const claims = JSON.parse(td.decode(base64UrlDecode(payloadB64))) as OidcClaims;

  const alg = header.alg;
  if (alg !== "RS256" && alg !== "ES256") {
    throw new Error("Unsupported ID token algorithm");
  }

  let keys = await fetchJwks(params.jwksUri, false);
  let jwk = keys.find((k) => (!header.kid || k.kid === header.kid) && (!k.use || k.use === "sig"));
  if (!jwk) {
    keys = await fetchJwks(params.jwksUri, true);
    jwk = keys.find((k) => (!header.kid || k.kid === header.kid) && (!k.use || k.use === "sig"));
  }
  if (!jwk) throw new Error("Matching JWKS key not found");

  const importAlg =
    alg === "RS256"
      ? ({ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const)
      : ({ name: "ECDSA", namedCurve: "P-256" } as const);
  const verifyAlg =
    alg === "RS256"
      ? ({ name: "RSASSA-PKCS1-v1_5" } as const)
      : ({ name: "ECDSA", hash: "SHA-256" } as const);

  const cryptoKey = await crypto.subtle.importKey("jwk", jwk, importAlg, false, ["verify"]);
  const verified = await crypto.subtle.verify(
    verifyAlg,
    cryptoKey,
    base64UrlDecode(sigB64),
    te.encode(`${headerB64}.${payloadB64}`),
  );
  if (!verified) throw new Error("ID token signature verification failed");

  const nowSec = Math.floor(Date.now() / 1000);
  const normIss = (s: string) => s.replace(/\/+$/, "");
  if (!claims.iss || normIss(claims.iss) !== normIss(params.expectedIssuer)) {
    throw new Error("ID token issuer mismatch");
  }
  const audMatch = Array.isArray(claims.aud)
    ? claims.aud.includes(params.expectedAudience)
    : claims.aud === params.expectedAudience;
  if (!audMatch) throw new Error("ID token audience mismatch");
  if (typeof claims.exp !== "number" || claims.exp <= nowSec - 60) {
    throw new Error("ID token expired");
  }
  if (!claims.nonce || !constantTimeEqual(claims.nonce, params.expectedNonce)) {
    throw new Error("ID token nonce mismatch");
  }
  if (!claims.sub || typeof claims.sub !== "string") {
    throw new Error("ID token missing subject");
  }

  return claims;
}
