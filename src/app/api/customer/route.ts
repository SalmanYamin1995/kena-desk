import { normalizePhone } from "@/lib/customer";
import { customerPurchases } from "@/server/customer";
import { BadRequest, getDb, handle } from "@/server/http";

// A POST, so the number stays out of addresses and server logs.
export function POST(request: Request) {
  const db = getDb();
  return handle(db, request, async () => {
    const body = await request.json().catch(() => null);
    const phone = typeof body?.phone === "string" ? normalizePhone(body.phone) : null;
    if (!phone) throw new BadRequest("Send a phone number.");
    return customerPurchases(db, phone);
  });
}
