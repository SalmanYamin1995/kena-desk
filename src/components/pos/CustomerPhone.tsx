"use client";

import { useEffect, useState } from "react";
import { addUnsent, normalizePhone, type Purchases, purchases } from "@/lib/customer";
import * as db from "@/lib/local/db";
import { taka } from "@/lib/money";
import { requestPurchases } from "@/lib/sync/api";
import { useStore } from "@/store/store";

/** The server's figures for a number, or null while unknown or out of reach. */
function useServerPurchases(phone: string | null) {
  const till = useStore((s) => s.till);
  const [found, setFound] = useState<{ phone: string; value: Purchases } | null>(null);
  useEffect(() => {
    if (!phone || !till) return;
    let stale = false;
    // Wait for typing to stop before asking.
    const timer = setTimeout(async () => {
      try {
        const server = await requestPurchases(till, phone);
        const unsent = [...(await db.pendingOps()), ...(await db.rejected()).map((r) => r.op)];
        if (!stale) setFound({ phone, value: addUnsent(server, unsent, useStore.getState().sales, phone) });
      } catch {
        // Offline: this till's own sales are shown instead.
      }
    }, 400);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [phone, till]);
  return found && found.phone === phone ? found.value : null;
}

export function CustomerPhone({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const phone = value.trim() ? normalizePhone(value) : null;
  const sales = useStore((s) => s.sales);
  const server = useServerPurchases(phone);
  const shown = server ?? (phone ? purchases(sales, phone) : null);
  const scope = server ? "" : " on this till";

  return (
    <div className="space-y-1 px-5 pt-4">
      <input
        type="tel"
        inputMode="tel"
        aria-label="Customer phone number"
        placeholder="Customer phone (optional)"
        className="field num"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <p aria-live="polite" className="min-h-5 text-sm text-muted">
        {value.trim() && !phone && <span className="text-danger">Enter a full phone number, or leave it empty.</span>}
        {shown &&
          (shown.count ? (
            <>
              <span className="num font-semibold text-ink">{shown.count}</span> earlier {shown.count === 1 ? "purchase" : "purchases"}
              {scope}, <span className="num font-semibold text-ink">{taka(shown.total)}</span> in total
            </>
          ) : (
            `No earlier purchases${scope}`
          ))}
      </p>
    </div>
  );
}
