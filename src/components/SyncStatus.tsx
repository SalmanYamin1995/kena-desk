"use client";

import { useState } from "react";
import { useSync } from "@/store/sync";
import { AttentionDialog } from "./AttentionDialog";

export function SyncStatus() {
  const { state, waiting, attention, setSetupOpen } = useSync();
  const [open, setOpen] = useState(false);

  const [text, dot] =
    state === "setup"
      ? ["Needs setup", "bg-red-600"]
      : state === "offline"
        ? [`Offline · ${waiting} waiting`, "bg-amber-500"]
        : state === null || waiting
          ? ["Sending…", "bg-amber-500"]
          : ["Synced", "bg-emerald-500"];
  const row = "flex w-full items-center justify-center gap-2 enabled:font-semibold enabled:text-danger enabled:underline lg:justify-start";

  return (
    <>
      {/* Its own line, so it never hides whether sales are still waiting. */}
      {attention.length > 0 && (
        <button type="button" title={`${attention.length} need attention`} onClick={() => setOpen(true)} className={row}>
          <span className="size-2 shrink-0 rounded-full bg-red-600" />
          <span className="max-lg:sr-only">{attention.length} need attention</span>
        </button>
      )}
      <button type="button" title={text} disabled={state !== "setup"} onClick={() => setSetupOpen(true)} className={row}>
        <span className={`size-2 shrink-0 rounded-full ${dot}`} />
        <span className="max-lg:sr-only" aria-live="polite">{text}</span>
      </button>
      {open && <AttentionDialog onClose={() => setOpen(false)} />}
    </>
  );
}
