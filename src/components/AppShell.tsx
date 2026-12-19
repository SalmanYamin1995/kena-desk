"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useStore } from "@/store/store";
import { startSync, useSync } from "@/store/sync";
import { useUi } from "@/store/ui";
import { ReceiptDialog } from "./receipt/ReceiptDialog";
import { SetupScreen } from "./SetupScreen";
import { SideNav } from "./SideNav";

export const focusScan = () => {
  const el = document.getElementById("scan") as HTMLInputElement | null;
  el?.focus();
  el?.select();
};

const isTyping = (t: EventTarget | null, key: string) =>
  t instanceof HTMLElement &&
  // A dropdown only needs letters for type-ahead; digits there are a scan.
  (t.isContentEditable || ["INPUT", "TEXTAREA"].includes(t.tagName) || (t.tagName === "SELECT" && !/^[0-9]$/.test(key)));

let claimed: Promise<boolean> | null = null;

/** Only one tab may run the register, so two copies never overwrite each other. */
function claimRegister() {
  return (claimed ??= new Promise<boolean>((resolve) => {
    if (!navigator.locks) return resolve(true);
    void navigator.locks.request("kena-desk-register", { ifAvailable: true }, (lock) => {
      resolve(Boolean(lock));
      // Held until this tab closes.
      return lock ? new Promise<never>(() => {}) : undefined;
    });
  }));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState("");
  const router = useRouter();
  const path = usePathname();
  const receiptId = useUi((s) => s.receiptId);
  const setUp = useStore((s) => Boolean(s.till));
  const { state: syncState, setupOpen, setSetupOpen } = useSync();

  useEffect(() => {
    void claimRegister()
      .then(async (mine) => {
        if (!mine) return setProblem("The register is already open in another tab.");
        await useStore.getState().hydrate();
        setReady(true);
        startSync();
        if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(console.error);
      })
      .catch((error) => {
        console.error(error);
        setProblem("Could not open the saved data on this device. Reload to try again.");
      });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The setup screen has no register behind it.
      if (!useStore.getState().till || (useSync.getState().state === "setup" && useSync.getState().setupOpen)) return;
      const ui = useUi.getState();
      const modalOpen = ui.paymentOpen || ui.receiptId !== null || document.querySelector("dialog[open]") !== null;
      if (["F2", "F4", "F8", "F9"].includes(e.key)) {
        e.preventDefault();
        if (modalOpen || e.repeat) return;
        if (path !== "/") {
          if (e.key === "F2") router.push("/");
          return;
        }
        if (e.key === "F2") focusScan();
        if (e.key === "F4") ui.hold();
        if (e.key === "F8") ui.clear();
        if (e.key === "F9") ui.openPayment();
        return;
      }
      // A scanner types wherever focus is, so send stray characters to the scan field.
      if (path === "/" && !modalOpen && !isTyping(e.target, e.key) && /^[a-z0-9]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        focusScan();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [path, router]);

  if (!ready) return <p className="p-6 text-sm text-muted">{problem || "Opening the register…"}</p>;

  if (!setUp) return <SetupScreen />;
  if (syncState === "setup" && setupOpen) return <SetupScreen onClose={() => setSetupOpen(false)} />;

  return (
    <div className="flex h-dvh">
      <SideNav />
      <main className="min-h-0 min-w-0 flex-1">
        {/* Keyed by route so each screen eases in. */}
        <div key={path} className="h-full animate-enter">{children}</div>
      </main>
      <Toast />
      {receiptId && <ReceiptDialog saleId={receiptId} />}
    </div>
  );
}

function Toast() {
  const toast = useUi((s) => s.toast);
  const dismiss = useUi((s) => s.dismiss);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(dismiss, 5000);
    return () => clearTimeout(t);
  }, [toast, dismiss]);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center">
      {toast && (
        <div
          className={`animate-enter pointer-events-auto flex max-w-lg items-center gap-3 rounded-lg py-1.5 pr-1.5 pl-4 text-sm font-medium text-white ${toast.tone === "error" ? "bg-danger" : "bg-ink"}`}
        >
          <span className="py-1.5">{toast.text}</span>
          {toast.undo && (
            <button type="button" className="h-9 rounded-md border border-white/40 px-3" onClick={() => { toast.undo?.(); dismiss(); }}>
              Undo
            </button>
          )}
          <button type="button" aria-label="Dismiss" className="grid size-9 place-items-center" onClick={dismiss}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
