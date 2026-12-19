import { catalog } from "@/server/catalog";
import { getDb, handle } from "@/server/http";

export function GET(request: Request) {
  const db = getDb();
  return handle(db, request, () => catalog(db, Number(new URL(request.url).searchParams.get("since")) || 0));
}
