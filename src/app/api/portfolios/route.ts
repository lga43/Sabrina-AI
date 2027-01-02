import { currentUser, snapshot } from "@/lib/session";
import { checkUpload, extractFile, UploadError } from "@/lib/extractFile";
import { classifyPortfolio } from "@/lib/portfolios/classify";
import { listPortfolios, savePortfolio, StorageOffError, storageConfigured } from "@/lib/portfolios/storage";
import { calculatePortfolioSummary } from "@/lib/fundsxp/pricingCalculator.mjs";

export const maxDuration = 60;

const fail = (status: number, message: string, code?: string) => Response.json({ error: message, code }, { status });
const STORAGE_OFF = () => fail(503, "Portfolio storage is not set up yet.", "storage_off");

async function paidUser(req: Request) {
  const u = await currentUser(req);
  if (!u) return { error: fail(401, "Please log in to continue.", "auth") };
  if (!snapshot(u).plan.upload) return { error: fail(403, "Saved portfolios are available on paid plans.", "limit") };
  return { user: u };
}

/** The signed-in user's saved portfolios, newest first. */
export async function GET(req: Request) {
  const { user, error } = await paidUser(req);
  if (error) return error;
  if (!storageConfigured()) return STORAGE_OFF();
  try {
    return Response.json({ portfolios: await listPortfolios(user.email) });
  } catch (e) {
    console.error("List portfolios failed:", e);
    return fail(500, "Your portfolios could not be loaded. Please try again.");
  }
}

/**
 * Check an uploaded file with the AI and, if it is a portfolio, save it.
 * The chat sends this alongside the chat request, so it never slows the answer down.
 * Returns { saved: false, verdict } for other files.
 */
export async function POST(req: Request) {
  const { user, error } = await paidUser(req);
  if (error) return error;
  if (!storageConfigured()) return STORAGE_OFF();

  try {
    const form = await req.formData().catch(() => null);
    const file = checkUpload(form?.get("file"));
    const bytes = Buffer.from(await file.arrayBuffer());
    const { text, portfolio, fundCount } = await extractFile(file.name, bytes);
    const verdict = await classifyPortfolio(file.name, text, fundCount);
    if (!verdict.isPortfolio) return Response.json({ saved: false, verdict });

    const totals = portfolio ? (calculatePortfolioSummary(portfolio) as { totalNav?: number }) : null;
    const { row, duplicate } = await savePortfolio({
      email: user.email,
      name: verdict.name || file.name.replace(/\.[^.]+$/, ""),
      fileName: file.name,
      mimeType: file.type,
      bytes,
      fundCount,
      totalNav: totals?.totalNav ? totals.totalNav : null,
      aiReason: verdict.reason,
      summary: portfolio,
    });
    return Response.json({ saved: true, duplicate, portfolio: row, verdict });
  } catch (e) {
    if (e instanceof UploadError) return fail(e.status, e.message);
    if (e instanceof StorageOffError) return STORAGE_OFF();
    console.error("Save portfolio failed:", e);
    return fail(500, "The portfolio could not be saved. Please try again.");
  }
}
