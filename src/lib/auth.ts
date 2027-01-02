import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const COOKIE = "sabrina_session";
const DAY = 24 * 60 * 60;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
  return "dev-only-secret-change-me";
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function sign(payload: object): string {
  const body = b64(JSON.stringify(payload));
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verify<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expect = createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as T;
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

export const sessionToken = (uid: string) => sign({ uid, exp: Date.now() + 14 * DAY * 1000 });
export const readSession = (token: string | undefined) => verify<{ uid: string; exp: number }>(token)?.uid ?? null;

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 14 * DAY,
};

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(password, salt, 64).toString("hex") };
}
export function checkPassword(password: string, salt: string, hash: string) {
  const a = Buffer.from(scryptSync(password, salt, 64).toString("hex"));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/* Human verification.
   Production: Cloudflare Turnstile (set NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY).
   Fallback when those are not set: a signed arithmetic challenge, so the flow works in demos. */
export function newChallenge() {
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 2 + Math.floor(Math.random() * 8);
  return { question: `What is ${a} + ${b}?`, token: sign({ ans: a + b, exp: Date.now() + 10 * 60 * 1000 }) };
}

export async function verifyHuman(input: { turnstile?: string; token?: string; answer?: string }, ip: string) {
  const ts = process.env.TURNSTILE_SECRET_KEY;
  if (ts) {
    if (!input.turnstile) return false;
    try {
      const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: ts, response: input.turnstile, remoteip: ip }),
      });
      const j = (await r.json()) as { success?: boolean };
      return j.success === true;
    } catch {
      return false;
    }
  }
  const p = verify<{ ans: number; exp: number }>(input.token);
  return !!p && Number(input.answer) === p.ans;
}

/* Tiny in-memory rate limiter (per instance). */
const hits = new Map<string, number[]>();
export function rateLimited(key: string, max = 10, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  return arr.length > max;
}

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
