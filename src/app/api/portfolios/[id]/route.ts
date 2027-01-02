import { currentUser, snapshot } from "@/lib/session";
import { deletePortfolio, portfolioDownloadUrl, storageConfigured } from "@/lib/portfolios/storage";

const fail = (status: number, message: string, code?: string) => Response.json({ error: message, code }, { status });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function access(req: Request, ctx: RouteContext<"/api/portfolios/[id]">) {
  const u = await currentUser(req);
  if (!u) return { error: fail(401, "Please log in to continue.", "auth") };
  if (!snapshot(u).plan.upload) return { error: fail(403, "Saved portfolios are available on paid plans.", "limit") };
  if (!storageConfigured()) return { error: fail(503, "Portfolio storage is not set up yet.", "storage_off") };
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return { error: fail(404, "Portfolio not found.") };
  return { email: u.email, id };
}

/** A short-lived download link: { url, fileName }. */
export async function GET(req: Request, ctx: RouteContext<"/api/portfolios/[id]">) {
  const a = await access(req, ctx);
  if (a.error) return a.error;
  try {
    const link = await portfolioDownloadUrl(a.email, a.id);
    return link ? Response.json(link) : fail(404, "Portfolio not found.");
  } catch (e) {
    console.error("Portfolio download link failed:", e);
    return fail(500, "The file could not be opened. Please try again.");
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/portfolios/[id]">) {
  const a = await access(req, ctx);
  if (a.error) return a.error;
  try {
    return (await deletePortfolio(a.email, a.id)) ? Response.json({ ok: true }) : fail(404, "Portfolio not found.");
  } catch (e) {
    console.error("Delete portfolio failed:", e);
    return fail(500, "The portfolio could not be deleted. Please try again.");
  }
}
