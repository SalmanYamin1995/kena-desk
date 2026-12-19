import { applyOps } from "@/server/apply";
import { BadRequest, getDb, handle } from "@/server/http";

export function POST(request: Request) {
  const db = getDb();
  return handle(db, request, async (till) => {
    const body = await request.json().catch(() => null);
    if (!Array.isArray(body?.ops) || body.ops.length > 50) throw new BadRequest("Send 1 to 50 entries.");
    return { results: await applyOps(db, till, body.ops) };
  });
}
