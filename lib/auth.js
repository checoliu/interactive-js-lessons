import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "pv_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_TTL_SEC = 30 * 24 * 60 * 60;

export function passwordsMatch(input, expected) {
  if (typeof input !== "string" || typeof expected !== "string") return false;
  if (!expected || input.length === 0 || input.length > 200) return false;
  const actualHash = createHash("sha256").update(input, "utf8").digest();
  const expectedHash = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(actualHash, expectedHash);
}

export function createSession(password, now = Date.now(), ttlMs = SESSION_TTL_MS) {
  const exp = String(now + ttlMs);
  const sig = createHmac("sha256", password).update(exp).digest("base64url");
  return `${exp}.${sig}`;
}

export function verifySession(token, password, now = Date.now()) {
  if (!password || typeof token !== "string" || token.length < 3 || token.length > 200) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const exp = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^\d+$/.test(exp) || Number(exp) <= now) return false;
  const expected = createHmac("sha256", password).update(exp).digest("base64url");
  const actualBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function readCookie(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const text = part.trim();
    const eq = text.indexOf("=");
    if (eq === -1) continue;
    if (text.slice(0, eq) === name) return text.slice(eq + 1);
  }
  return "";
}

export function requestIsHttps(request) {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim() === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

function cookieSuffix(request, maxAge, path) {
  const secure = requestIsHttps(request) ? "; Secure" : "";
  return `HttpOnly; Path=${path}; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function sessionCookie(token, request, path) {
  return `${SESSION_COOKIE}=${token}; ${cookieSuffix(request, SESSION_TTL_SEC, path)}`;
}

export function clearSessionCookie(request, path) {
  return `${SESSION_COOKIE}=; ${cookieSuffix(request, 0, path)}`;
}
