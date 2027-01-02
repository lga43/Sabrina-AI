import { readSession, COOKIE } from "./auth";
import { findById, today, type User } from "./store";
import { PLANS, TRIAL_MS } from "./plans";

export function cookieFrom(req: Request) {
  const m = req.headers.get("cookie")?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
  return m?.[1];
}

export async function currentUser(req: Request): Promise<User | null> {
  const uid = readSession(cookieFrom(req));
  return uid ? findById(uid) : null;
}

export function snapshot(u: User) {
  const plan = PLANS[u.plan];
  const used = u.usage.date === today() ? u.usage.count : 0;
  const trialEndsAt = plan.trialDays ? u.createdAt + TRIAL_MS : null;
  return {
    email: u.email,
    plan: { id: plan.id, name: plan.name, upload: plan.upload },
    usage: { used, limit: plan.dailyPrompts },
    trialEndsAt,
    trialExpired: trialEndsAt !== null && Date.now() > trialEndsAt,
  };
}
