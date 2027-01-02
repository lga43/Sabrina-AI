import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PlanId } from "./plans";
import { hashPassword } from "./auth";

/**
 * User store. DEMO IMPLEMENTATION: a JSON file in the OS temp dir.
 * It persists locally, but on Vercel it is ephemeral (per instance, cleared on redeploy).
 * Replace these functions with a real database (Postgres, Upstash, etc.) before real users sign up.
 */
export type User = {
  id: string;
  email: string;
  salt: string;
  hash: string;
  plan: PlanId;
  createdAt: number;
  usage: { date: string; count: number };
};

const FILE = join(tmpdir(), "sabrina-users.json");
let cache: User[] | null = null;

async function load(): Promise<User[]> {
  if (cache) return cache;
  try {
    cache = JSON.parse(await fs.readFile(FILE, "utf8")) as User[];
  } catch {
    cache = [];
  }
  // Optional demo account for client reviews, defined by env vars so it survives ephemeral storage.
  const de = process.env.DEMO_EMAIL?.toLowerCase();
  const dp = process.env.DEMO_PASSWORD;
  if (de && dp && !cache.some((u) => u.email === de)) {
    const { salt, hash } = hashPassword(dp);
    cache.push({ id: "demo-account", email: de, salt, hash, plan: "pro", createdAt: Date.now(), usage: { date: today(), count: 0 } });
  }
  return cache;
}
async function save() {
  try {
    await fs.writeFile(FILE, JSON.stringify(cache ?? []));
  } catch {
    /* read-only filesystem: keep in memory */
  }
}

export const today = () => new Date().toISOString().slice(0, 10);

export async function findByEmail(email: string) {
  return (await load()).find((u) => u.email === email.toLowerCase()) ?? null;
}
export async function findById(id: string) {
  return (await load()).find((u) => u.id === id) ?? null;
}
export async function createUser(email: string, salt: string, hash: string) {
  const users = await load();
  const u: User = { id: randomUUID(), email: email.toLowerCase(), salt, hash, plan: "trial", createdAt: Date.now(), usage: { date: today(), count: 0 } };
  users.push(u);
  await save();
  return u;
}
export async function bumpUsage(u: User) {
  if (u.usage.date !== today()) u.usage = { date: today(), count: 0 };
  u.usage.count += 1;
  await save();
}
