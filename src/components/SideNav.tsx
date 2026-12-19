"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Package, Receipt, ShoppingCart, UserRound } from "lucide-react";
import { useStore } from "@/store/store";
import { SyncStatus } from "./SyncStatus";

const LINKS = [
  { href: "/", label: "Point of sale", icon: ShoppingCart },
  { href: "/inventory", label: "Inventory", icon: Package },
  { href: "/history", label: "Sales history", icon: Receipt },
  { href: "/reports", label: "Reports", icon: BarChart3 },
];

export function SideNav() {
  const path = usePathname();
  const shift = useStore((s) => s.shift);
  const open = !shift.closedAt;
  const status = open ? "Shift open" : "Shift closed";

  return (
    <div className="flex w-16 shrink-0 flex-col border-r border-line bg-card lg:w-48">
      <p className="flex h-16 shrink-0 items-center justify-center border-b border-line text-base font-bold tracking-tight lg:justify-start lg:px-4">
        <span className="max-lg:hidden">Kena Desk</span>
        <span className="lg:hidden" aria-hidden>KD</span>
      </p>
      <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto p-2">
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            title={label}
            aria-current={path === href ? "page" : undefined}
            className={`flex h-11 items-center justify-center gap-3 rounded-md px-3 text-sm font-medium lg:justify-start ${path === href ? "bg-ink text-white" : "text-muted hover:bg-canvas hover:text-ink"}`}
          >
            <Icon size={18} className="shrink-0" />
            <span className="max-lg:sr-only">{label}</span>
          </Link>
        ))}
      </nav>
      <div className="shrink-0 space-y-1 border-t border-line p-3 text-xs text-muted">
        <SyncStatus />
        <p className="flex items-center justify-center gap-2 lg:justify-start" title={status}>
          <span className={`size-2 shrink-0 rounded-full ${open ? "bg-emerald-500" : "bg-amber-500"}`} />
          <span className="max-lg:sr-only">{status}</span>
        </p>
        <p className="flex items-center justify-center gap-2 lg:justify-start" title={shift.cashier}>
          <UserRound size={14} className="shrink-0" />
          <span className="truncate max-lg:sr-only">{shift.cashier}</span>
        </p>
      </div>
    </div>
  );
}
