import { NextResponse } from "next/server";
import { checkPassword, clientIp, COOKIE, cookieOptions, rateLimited, sessionToken } from "@/lib/auth";
import { findByEmail } from "@/lib/store";
import { snapshot } from "@/lib/session";

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (rateLimited(`login:${ip}`, 12)) return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });

  const b = (await req.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = (b?.email ?? "").trim().toLowerCase();
  const user = email ? await findByEmail(email) : null;
  if (!user || !b?.password || !checkPassword(b.password, user.salt, user.hash)) {
    return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, me: snapshot(user) });
  res.cookies.set(COOKIE, sessionToken(user.id), cookieOptions);
  return res;
}
