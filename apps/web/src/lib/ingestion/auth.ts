import crypto from "node:crypto";

/**
 * Bearer-token authentication for the ingestion endpoint.
 *
 * The shared secret (INGESTION_API_TOKEN) lives only in server environment
 * variables — never committed, never sent to the browser. Comparison is
 * constant-time to avoid leaking the token via timing.
 */

export function getIngestionToken(): string | null {
  const token = process.env.INGESTION_API_TOKEN?.trim();
  return token && token.length > 0 ? token : null;
}

function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    // Still do a comparison to keep timing roughly uniform, then fail.
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Extract and verify the bearer token from a request. */
export function isAuthorized(request: Request): boolean {
  const expected = getIngestionToken();
  if (!expected) return false; // ingestion disabled if no secret configured
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return false;
  return timingSafeEqual(match[1].trim(), expected);
}
