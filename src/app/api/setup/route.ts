import { catalog } from "@/server/catalog";
import { getDb, handle } from "@/server/http";
import { setupInfo } from "@/server/tills";

export function POST(request: Request) {
  const db = getDb();
  return handle(db, request, async (till) => ({ ...(await setupInfo(db, till)), ...(await catalog(db, 0)) }));
}
