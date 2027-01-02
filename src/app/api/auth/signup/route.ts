import { clientIp, hashPassword, rateLimited, verifyHuman } from "@/lib/auth";
import { createUser, findByEmail } from "@/lib/store";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (rateLimited(`signup:${ip}`, 8)) return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });

  const b = (await req.json().catch(() => null)) as {
    email?: string;
    password?: string;
    website?: string;
    turnstile?: string;
    token?: string;
    answer?: string;
  } | null;
  if (!b) return Response.json({ error: "Invalid request." }, { status: 400 });
  if (b.website) return Response.json({ ok: true }); // honeypot: pretend success

  const email = (b.email ?? "").trim().toLowerCase();
  const password = b.password ?? "";
  if (!EMAIL.test(email) || email.length > 120) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  if (password.length < 8 || password.length > 100) return Response.json({ error: "Password must be at least 8 characters." }, { status: 400 });

  if (!(await verifyHuman(b, ip))) return Response.json({ error: "Human verification failed. Please try again.", code: "human" }, { status: 400 });

  if (await findByEmail(email)) return Response.json({ error: "An account with this email already exists. Log in instead.", code: "exists" }, { status: 409 });

  const { salt, hash } = hashPassword(password);
  await createUser(email, salt, hash);
  return Response.json({ ok: true, email });
}
