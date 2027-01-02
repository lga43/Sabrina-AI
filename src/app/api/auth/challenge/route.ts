import { newChallenge } from "@/lib/auth";

export async function GET() {
  return Response.json(newChallenge(), { headers: { "cache-control": "no-store" } });
}
