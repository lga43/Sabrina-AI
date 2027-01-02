// One-time Supabase setup for saved portfolios: creates the table (from
// supabase/migrations/0001_portfolios.sql) and the private "portfolios" bucket, then checks both.
//
//   npm run setup:supabase
//
// Reads SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_DB_URL from .env.local (or the
// environment). SUPABASE_DB_URL is only needed here, to create the table; without it, paste the
// SQL file into the Supabase SQL editor instead and run this script to create and check the rest.
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const root = new URL("..", import.meta.url);
const envFile = new URL(".env.local", root);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
  process.exit(1);
}

if (SUPABASE_DB_URL) {
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    await db.query(readFileSync(new URL("supabase/migrations/0001_portfolios.sql", root), "utf8"));
    console.log("✓ Table public.portfolios is ready");
  } finally {
    await db.end();
  }
} else {
  console.log("- SUPABASE_DB_URL not set: skipping the table (run the SQL file in the Supabase SQL editor)");
}

const s = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: bucket } = await s.storage.getBucket("portfolios");
if (bucket) {
  console.log(`✓ Bucket "portfolios" exists (${bucket.public ? "PUBLIC - make it private" : "private"})`);
} else {
  const { error } = await s.storage.createBucket("portfolios", { public: false, fileSizeLimit: 10 * 1024 * 1024 });
  if (error) throw error;
  console.log('✓ Bucket "portfolios" created (private)');
}

const check = await s.from("portfolios").select("id", { count: "exact", head: true });
if (check.error) {
  console.error(`✗ The portfolios table is not reachable: ${check.error.message}`);
  process.exit(1);
}
console.log(`✓ Table check passed (${check.count ?? 0} saved portfolios)`);
