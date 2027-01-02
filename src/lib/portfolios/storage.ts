/**
 * Saved portfolios in Supabase: the file in a private Storage bucket, a row in the
 * `portfolios` table (supabase/migrations/0001_portfolios.sql). Server only: it uses the
 * service-role key, and every query is filtered by the signed-in user's email. Users are keyed
 * by email because Sabrina's account store is a file that is reset on each Vercel instance.
 */
import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const BUCKET = "portfolios";
const TABLE = "portfolios";
const SIGNED_URL_SECONDS = 60;

export type PortfolioRow = {
  id: string;
  name: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number;
  fund_count: number;
  total_nav: number | null;
  ai_reason: string | null;
  created_at: string;
};
const LIST_COLUMNS = "id, name, file_name, mime_type, size_bytes, fund_count, total_nav, ai_reason, created_at";

export class StorageOffError extends Error {
  constructor() {
    super("Portfolio storage is not set up yet.");
  }
}

let client: SupabaseClient | null = null;
let bucketReady: Promise<void> | null = null;

export const storageConfigured = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

function db(): SupabaseClient {
  if (!storageConfigured()) throw new StorageOffError();
  client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

/** Create the private bucket on first use, so setup needs only the SQL migration. */
function ensureBucket(s: SupabaseClient): Promise<void> {
  bucketReady ??= (async () => {
    const { data } = await s.storage.getBucket(BUCKET);
    if (data) return;
    const { error } = await s.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 10 * 1024 * 1024 });
    if (error && !/already exists/i.test(error.message)) throw error;
  })().catch((e) => {
    bucketReady = null; // try again next time
    throw e;
  });
  return bucketReady;
}

const ownerKey = (email: string) => email.trim().toLowerCase();
/** Folder per user, named by a hash so emails don't appear in storage paths. */
const ownerFolder = (email: string) => createHash("sha256").update(ownerKey(email)).digest("hex").slice(0, 32);

export type SaveInput = {
  email: string;
  name: string;
  fileName: string;
  mimeType: string;
  bytes: Buffer;
  fundCount: number;
  totalNav: number | null;
  aiReason: string;
  /** Priced funds from the FundsXP parser, kept for later use. */
  summary: unknown;
};

/** Save a portfolio. The same file uploaded twice by one user is saved once. */
export async function savePortfolio(input: SaveInput): Promise<{ row: PortfolioRow; duplicate: boolean }> {
  const s = db();
  const owner = ownerKey(input.email);
  const contentHash = createHash("sha256").update(input.bytes).digest("hex");

  const existing = await s.from(TABLE).select(LIST_COLUMNS).eq("owner_email", owner).eq("content_hash", contentHash).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return { row: existing.data as PortfolioRow, duplicate: true };

  await ensureBucket(s);
  const id = randomUUID();
  const safeName = input.fileName.replace(/[^\w.\- ]+/g, "_").slice(-120);
  const path = `${ownerFolder(owner)}/${id}/${safeName}`;
  const up = await s.storage.from(BUCKET).upload(path, input.bytes, { contentType: input.mimeType || "application/octet-stream", upsert: false });
  if (up.error) throw up.error;

  const ins = await s
    .from(TABLE)
    .insert({
      id,
      owner_email: owner,
      name: input.name.slice(0, 120),
      file_name: input.fileName.slice(0, 255),
      file_path: path,
      mime_type: input.mimeType || null,
      size_bytes: input.bytes.length,
      content_hash: contentHash,
      fund_count: input.fundCount,
      total_nav: input.totalNav,
      ai_reason: input.aiReason || null,
      summary: input.summary ?? null,
    })
    .select(LIST_COLUMNS)
    .single();
  if (ins.error) {
    await s.storage.from(BUCKET).remove([path]); // don't leave an orphan file
    // Two uploads of the same file at once: the unique index stops the second.
    if (ins.error.code === "23505") {
      const again = await s.from(TABLE).select(LIST_COLUMNS).eq("owner_email", owner).eq("content_hash", contentHash).single();
      if (again.data) return { row: again.data as PortfolioRow, duplicate: true };
    }
    throw ins.error;
  }
  return { row: ins.data as PortfolioRow, duplicate: false };
}

export async function listPortfolios(email: string): Promise<PortfolioRow[]> {
  const { data, error } = await db().from(TABLE).select(LIST_COLUMNS).eq("owner_email", ownerKey(email)).order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []) as PortfolioRow[];
}

async function ownedPath(s: SupabaseClient, email: string, id: string): Promise<{ path: string; fileName: string } | null> {
  const { data, error } = await s.from(TABLE).select("file_path, file_name").eq("id", id).eq("owner_email", ownerKey(email)).maybeSingle();
  if (error) throw error;
  return data ? { path: data.file_path as string, fileName: data.file_name as string } : null;
}

/** A short-lived download link, or null if the portfolio isn't the user's. */
export async function portfolioDownloadUrl(email: string, id: string): Promise<{ url: string; fileName: string } | null> {
  const s = db();
  const found = await ownedPath(s, email, id);
  if (!found) return null;
  const { data, error } = await s.storage.from(BUCKET).createSignedUrl(found.path, SIGNED_URL_SECONDS, { download: found.fileName });
  if (error) throw error;
  return { url: data.signedUrl, fileName: found.fileName };
}

/** Delete the row and the file. Returns false if the portfolio isn't the user's. */
export async function deletePortfolio(email: string, id: string): Promise<boolean> {
  const s = db();
  const found = await ownedPath(s, email, id);
  if (!found) return false;
  const del = await s.from(TABLE).delete().eq("id", id).eq("owner_email", ownerKey(email));
  if (del.error) throw del.error;
  const rm = await s.storage.from(BUCKET).remove([found.path]);
  if (rm.error) console.error("Portfolio file left in storage:", rm.error.message);
  return true;
}
