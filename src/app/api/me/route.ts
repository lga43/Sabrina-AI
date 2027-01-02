import { currentUser, snapshot } from "@/lib/session";

export async function GET(req: Request) {
  const u = await currentUser(req);
  return Response.json({ me: u ? snapshot(u) : null }, { headers: { "cache-control": "no-store" } });
}
