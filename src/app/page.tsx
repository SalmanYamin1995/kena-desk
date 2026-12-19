"use client";

import { CartPanel } from "@/components/pos/CartPanel";
import { CatalogGrid } from "@/components/pos/CatalogGrid";
import { PaymentModal } from "@/components/pos/PaymentModal";
import { ScanInput } from "@/components/pos/ScanInput";
import { PageHeader } from "@/components/ui";
import { useUi } from "@/store/ui";

export default function PosPage() {
  const paying = useUi((s) => s.paymentOpen);
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Point of sale">
        <div className="w-full max-w-md min-w-48 flex-1"><ScanInput /></div>
      </PageHeader>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] grid-rows-[minmax(0,1fr)]">
        <CatalogGrid />
        <CartPanel />
      </div>
      {paying && <PaymentModal />}
    </div>
  );
}
