"use server";

import { headers } from "next/headers";

export type LeadState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<"name" | "email" | "firm" | "role", string>>;
};

const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com", "msn.com",
  "aol.com", "icloud.com", "me.com", "proton.me", "protonmail.com", "gmx.com", "mail.com", "yandex.com",
]);

// Best-effort, per-instance rate limit. Put a real limiter (Upstash, Vercel WAF) in front for production.
const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
const MAX_HITS = 5;

export async function submitLead(_prev: LeadState, formData: FormData): Promise<LeadState> {
  // Honeypot: bots fill the hidden field. Pretend success.
  if (String(formData.get("website") ?? "").length > 0) return { status: "success" };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_HITS) {
    return { status: "error", message: "Too many requests. Please try again in a few minutes." };
  }
  hits.set(ip, [...recent, now]);

  const get = (k: string) => String(formData.get(k) ?? "").trim().slice(0, 2000);
  const name = get("name");
  const email = get("email").toLowerCase();
  const firm = get("firm");
  const role = get("role");

  const fieldErrors: NonNullable<LeadState["fieldErrors"]> = {};
  if (name.length < 2) fieldErrors.name = "Please enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fieldErrors.email = "Enter a valid email address.";
  else if (FREE_MAIL.has(email.split("@")[1])) fieldErrors.email = "Please use your work email so we can verify your firm.";
  if (firm.length < 2) fieldErrors.firm = "Please enter your firm.";
  if (!role) fieldErrors.role = "Choose the closest role.";
  if (Object.keys(fieldErrors).length) return { status: "error", fieldErrors, message: "Please check the highlighted fields." };

  const payload = {
    name, email, firm, role,
    aum: get("aum"),
    goal: get("goal"),
    source: get("source") || "unknown",
    receivedAt: new Date().toISOString(),
  };

  const webhook = process.env.LEADS_WEBHOOK_URL;
  if (!webhook) {
    if (process.env.NODE_ENV === "production") {
      return { status: "error", message: "We could not submit this right now. Please email us instead." };
    }
    console.log("[dev] LEADS_WEBHOOK_URL not set. Lead received for source:", payload.source);
    return { status: "success" };
  }

  try {
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Webhook ${res.status}`);
    return { status: "success" };
  } catch {
    return { status: "error", message: "We could not submit this right now. Please try again or email us." };
  }
}
