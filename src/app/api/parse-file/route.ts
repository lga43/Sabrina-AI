import { currentUser, snapshot } from "@/lib/session";
import { checkUpload, extractFile, UploadError } from "@/lib/extractFile";

export const maxDuration = 60;

const fail = (status: number, message: string, code?: string) => Response.json({ error: message, code }, { status });

export async function POST(req: Request) {
  const u = await currentUser(req);
  if (!u) return fail(401, "Please log in to continue.", "auth");
  if (!snapshot(u).plan.upload) return fail(403, "Document upload is available on paid plans.", "limit");

  try {
    const form = await req.formData().catch(() => null);
    const file = checkUpload(form?.get("file"));
    const { text, portfolio } = await extractFile(file.name, Buffer.from(await file.arrayBuffer()));
    return Response.json({ text, portfolio });
  } catch (e) {
    if (e instanceof UploadError) return fail(e.status, e.message);
    throw e;
  }
}
