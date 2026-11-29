// Checks the signed handoff Exceed the Odds sends when an Owner or Admin opens the matcher: a compact JWS signed
// ES256 with ETO's private key. Only the public half lives here (it is public). Plain WebCrypto, so it runs in
// Deno and in the tests alike. Every failure gives the same answer to the caller; `why` is for tests and logs.

/** ETO's signing key, public half. kid names the key so a new one can be added beside it. */
export const ETO_PUBLIC_KEY = {
  kty: "EC", crv: "P-256", kid: "gm-eto-2026-11", alg: "ES256", use: "sig",
  x: "pebsevpObK_9aA3vHsAcwF4-uDGmwborZf38rHiNPVk", y: "W0KrRihU5C-WblY81KlVvVfVvI6NKbMEbnOUIiaqgfA",
};

export const ISSUER = "exceed-the-odds";
export const AUDIENCE = "grant-matcher";
export const MAX_LIFE = 60; // seconds from iat to exp
export const SKEW = 5; // seconds of clock difference allowed
export const MAX_LENGTH = 4096;
export const ROLES = ["owner", "admin"];

export interface EtoClaims { sub: string; email: string; role: string; jti: string; iat: number; exp: number }
export type Verified = { ok: true; claims: EtoClaims } | { ok: false; why: string };

const PART = /^[A-Za-z0-9_-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,63}$/;

const bytes = (b64u: string) => Uint8Array.from(atob(b64u.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const text = (b64u: string) => new TextDecoder().decode(bytes(b64u));
const fail = (why: string): Verified => ({ ok: false, why });

/** `now` is in seconds. Returns the claims only when the signature and every claim check out. */
export async function verifyAssertion(jws: unknown, now: number, key: Record<string, unknown> = ETO_PUBLIC_KEY): Promise<Verified> {
  if (typeof jws !== "string" || jws.length > MAX_LENGTH) return fail("shape");
  const parts = jws.split(".");
  if (parts.length !== 3 || !parts.every((p) => PART.test(p))) return fail("shape");
  let header: Record<string, unknown>, claims: Record<string, unknown>;
  try { header = JSON.parse(text(parts[0])); claims = JSON.parse(text(parts[1])); } catch { return fail("json"); }
  if (!header || !claims || typeof header !== "object" || typeof claims !== "object") return fail("json");
  if (header.alg !== "ES256" || header.kid !== key.kid || "crit" in header) return fail("header");

  let ok = false;
  try {
    const pub = await crypto.subtle.importKey("jwk", { kty: key.kty, crv: key.crv, x: key.x, y: key.y } as JsonWebKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const sig = bytes(parts[2]);
    ok = sig.length === 64 && (await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, sig, new TextEncoder().encode(`${parts[0]}.${parts[1]}`)));
  } catch { return fail("signature"); }
  if (!ok) return fail("signature");

  const { iss, aud, sub, email, role, jti, iat, exp } = claims;
  if (iss !== ISSUER || aud !== AUDIENCE) return fail("iss/aud");
  if (typeof iat !== "number" || typeof exp !== "number" || !Number.isInteger(iat) || !Number.isInteger(exp)) return fail("times");
  if (iat > now + SKEW) return fail("future");
  if (now >= exp + SKEW) return fail("expired");
  if (exp <= iat || exp - iat > MAX_LIFE) return fail("life");
  if (typeof role !== "string" || !ROLES.includes(role)) return fail("role");
  if (typeof sub !== "string" || !sub || sub.length > 128) return fail("sub");
  if (typeof email !== "string" || !EMAIL.test(email) || email !== email.toLowerCase()) return fail("email");
  if (typeof jti !== "string" || !UUID.test(jti)) return fail("jti");
  return { ok: true, claims: { sub, email, role, jti, iat, exp } };
}
